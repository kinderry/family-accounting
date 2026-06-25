require('dotenv').config();
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = 3000;
const DB_PATH = path.join(__dirname, 'db.sqlite');

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

const upload = multer({ storage: multer.memoryStorage() });

// Database setup
const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initDb();
    }
});

function initDb() {
    db.serialize(() => {
        // Users table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            avatar TEXT
        )`);

        // Assets/Accounts table
        db.run(`CREATE TABLE IF NOT EXISTS accounts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            type TEXT, -- 'cash', 'bank', 'alipay', 'wechat', 'stock'
            balance REAL DEFAULT 0,
            principal REAL DEFAULT 0,
            user_id INTEGER,
            FOREIGN KEY(user_id) REFERENCES users(id)
        )`);

        // Check if principal column exists, add if not
        db.all("PRAGMA table_info(accounts)", (err, rows) => {
            if (!err && rows) {
                const hasPrincipal = rows.some(row => row.name === 'principal');
                if (!hasPrincipal) {
                    db.run("ALTER TABLE accounts ADD COLUMN principal REAL DEFAULT 0");
                    console.log("Added 'principal' column to accounts table.");
                }
            }
        });

        // Categories table
        db.run(`CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            type TEXT NOT NULL, -- 'expense', 'income'
            icon TEXT
        )`);

        // Transactions table
        db.run(`CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            amount REAL NOT NULL,
            type TEXT NOT NULL, -- 'expense', 'income'
            category_id INTEGER,
            account_id INTEGER,
            user_id INTEGER,
            date TEXT NOT NULL, -- YYYY-MM-DD HH:MM:SS
            note TEXT,
            FOREIGN KEY(category_id) REFERENCES categories(id),
            FOREIGN KEY(account_id) REFERENCES accounts(id),
            FOREIGN KEY(user_id) REFERENCES users(id)
        )`);

        // Seed initial data if empty
        db.get("SELECT count(*) as count FROM users", (err, row) => {
            if (row.count === 0) {
                console.log("Seeding database...");
                const stmtUser = db.prepare("INSERT INTO users (name, avatar) VALUES (?, ?)");
                stmtUser.run("爸爸", "👨");
                stmtUser.run("妈妈", "👩");
                stmtUser.finalize();

                const stmtCat = db.prepare("INSERT INTO categories (name, type, icon) VALUES (?, ?, ?)");
                stmtCat.run("餐饮", "expense", "🍔");
                stmtCat.run("交通", "expense", "🚗");
                stmtCat.run("购物", "expense", "🛍️");
                stmtCat.run("工资", "income", "💰");
                stmtCat.finalize();
                
                const stmtAcc = db.prepare("INSERT INTO accounts (name, type, balance, user_id) VALUES (?, ?, ?, ?)");
                stmtAcc.run("微信钱包", "wechat", 1000, 1);
                stmtAcc.run("支付宝", "alipay", 2000, 2);
                stmtAcc.finalize();
            }
        });

        // Budgets table
        db.run(`CREATE TABLE IF NOT EXISTS budgets (
            month TEXT PRIMARY KEY,
            amount REAL
        )`);

        // Transfers table
        db.run(`CREATE TABLE IF NOT EXISTS transfers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            from_account_id INTEGER,
            to_account_id INTEGER,
            amount REAL,
            date TEXT,
            note TEXT,
            FOREIGN KEY(from_account_id) REFERENCES accounts(id),
            FOREIGN KEY(to_account_id) REFERENCES accounts(id)
        )`);
    });
}

// API Endpoints

// Get all users
app.get('/api/users', (req, res) => {
    db.all("SELECT * FROM users", [], (err, rows) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: rows });
    });
});

// Add user
app.post('/api/users', (req, res) => {
    const { name, avatar } = req.body;
    db.run("INSERT INTO users (name, avatar) VALUES (?, ?)", [name, avatar || '👤'], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ id: this.lastID });
    });
});

// Delete user
app.delete('/api/users/:id', (req, res) => {
    db.run("DELETE FROM users WHERE id = ?", req.params.id, function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ message: "deleted", changes: this.changes });
    });
});

// Update user
app.put('/api/users/:id', (req, res) => {
    const { name, avatar } = req.body;
    db.run("UPDATE users SET name = ?, avatar = ? WHERE id = ?", [name, avatar, req.params.id], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ message: "updated", changes: this.changes });
    });
});

// Get budget
app.get('/api/budget', (req, res) => {
    const { month } = req.query;
    db.get("SELECT amount FROM budgets WHERE month = ?", [month], (err, row) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: { amount: row ? row.amount : 0 } }); // Default to 0 if not set
    });
});

// Set budget
app.post('/api/budget', (req, res) => {
    const { month, amount } = req.body;
    db.run("INSERT OR REPLACE INTO budgets (month, amount) VALUES (?, ?)", [month, amount], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ message: "success" });
    });
});

// Get all accounts (Assets)
app.get('/api/accounts', (req, res) => {
    const userId = req.query.user_id;
    let sql = "SELECT accounts.*, users.name as user_name FROM accounts LEFT JOIN users ON accounts.user_id = users.id";
    let params = [];
    if (userId) {
        sql += " WHERE user_id = ?";
        params.push(userId);
    }
    db.all(sql, params, (err, rows) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: rows });
    });
});

// Add account
app.post('/api/accounts', (req, res) => {
    let { name, type, balance, principal, user_id } = req.body;
    balance = Math.round(parseFloat(balance) * 100) / 100 || 0;
    principal = Math.round(parseFloat(principal) * 100) / 100 || 0;
    db.run("INSERT INTO accounts (name, type, balance, principal, user_id) VALUES (?, ?, ?, ?, ?)", [name, type, balance, principal, user_id], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ id: this.lastID });
    });
});

// Update account
app.put('/api/accounts/:id', (req, res) => {
    let { name, type, balance, principal, user_id } = req.body;
    balance = Math.round(parseFloat(balance) * 100) / 100 || 0;
    principal = Math.round(parseFloat(principal) * 100) / 100 || 0;
    db.run("UPDATE accounts SET name = ?, type = ?, balance = ?, principal = ?, user_id = ? WHERE id = ?", [name, type, balance, principal, user_id, req.params.id], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ changes: this.changes });
    });
});

// Delete account
app.delete('/api/accounts/:id', (req, res) => {
    db.run("DELETE FROM accounts WHERE id = ?", req.params.id, function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ message: "deleted", changes: this.changes });
    });
});

// Get all categories
app.get('/api/categories', (req, res) => {
    db.all("SELECT * FROM categories", [], (err, rows) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: rows });
    });
});

// Add category
app.post('/api/categories', (req, res) => {
    const { name, type, icon } = req.body;
    db.run("INSERT INTO categories (name, type, icon) VALUES (?, ?, ?)", [name, type, icon], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ id: this.lastID });
    });
});

// Update category
app.put('/api/categories/:id', (req, res) => {
    const { name, type, icon } = req.body;
    db.run("UPDATE categories SET name = ?, type = ?, icon = ? WHERE id = ?", [name, type, icon, req.params.id], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ changes: this.changes });
    });
});

// Delete category
app.delete('/api/categories/:id', (req, res) => {
    db.run("DELETE FROM categories WHERE id = ?", req.params.id, function(err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ message: "deleted", changes: this.changes });
    });
});

// Get transactions
app.get('/api/transactions', (req, res) => {
    const { month, user_id, date, recent_days, start_month, end_month } = req.query;
    let sql = `
        SELECT t.*, c.name as category_name, c.icon as category_icon, u.name as user_name 
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        LEFT JOIN users u ON t.user_id = u.id
        WHERE 1=1
    `;
    let params = [];

    if (recent_days) {
        sql += ` AND t.date >= date('now', 'localtime', '-' || ? || ' days')`;
        params.push(parseInt(recent_days));
    } else if (start_month && end_month) {
        sql += " AND substr(t.date, 1, 7) >= ? AND substr(t.date, 1, 7) <= ?";
        params.push(start_month, end_month);
    } else if (month) { // Format: YYYY-MM
        sql += " AND substr(t.date, 1, 7) = ?";
        params.push(month);
    }
    
    if (date) { // Format: YYYY-MM-DD
        sql += " AND strftime('%Y-%m-%d', t.date) = ?";
        params.push(date);
    }
    if (user_id) {
        sql += " AND t.user_id = ?";
        params.push(user_id);
    }

    sql += " ORDER BY t.date DESC";

    db.all(sql, params, (err, rows) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: rows });
    });
});

// Add transaction
app.post('/api/transactions', (req, res) => {
    let { amount, type, category_id, account_id, user_id, date, note } = req.body;
    amount = Math.round(parseFloat(amount) * 100) / 100; // Round to 2 decimal places

    const sql = `INSERT INTO transactions (amount, type, category_id, account_id, user_id, date, note) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const params = [amount, type, category_id, account_id, user_id, date, note];
    
    db.run(sql, params, function(err) {
        if (err) return res.status(400).json({ error: err.message });
        
        // Update account balance
        const balanceChange = type === 'income' ? amount : -amount;
        // Use ROUND() in SQLite to ensure precision
        db.run("UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?", [balanceChange, account_id]);

        res.json({ message: "success", id: this.lastID });
    });
});

// Update transaction
app.put('/api/transactions/:id', (req, res) => {
    let { amount, type, category_id, account_id, user_id, date, note } = req.body;
    amount = Math.round(parseFloat(amount) * 100) / 100; // Round to 2 decimal places
    const id = req.params.id;

    // First get the old transaction to revert balance
    db.get("SELECT * FROM transactions WHERE id = ?", [id], (err, oldTx) => {
        if (err || !oldTx) return res.status(400).json({ error: "Transaction not found" });

        // Revert old balance
        const revertChange = oldTx.type === 'income' ? -oldTx.amount : oldTx.amount;
        db.run("UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?", [revertChange, oldTx.account_id], (err) => {
             if (err) return res.status(400).json({ error: err.message });
             
             // Update transaction
             const sql = `UPDATE transactions SET amount = ?, type = ?, category_id = ?, account_id = ?, user_id = ?, date = ?, note = ? WHERE id = ?`;
             const params = [amount, type, category_id, account_id, user_id, date, note, id];
             
             db.run(sql, params, function(err) {
                 if (err) return res.status(400).json({ error: err.message });
                 
                 // Apply new balance
                 const newChange = type === 'income' ? amount : -amount;
                 db.run("UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?", [newChange, account_id]);
                 
                 res.json({ message: "updated", changes: this.changes });
             });
        });
    });
});

// Delete transaction
app.delete('/api/transactions/:id', (req, res) => {
    const id = req.params.id;
    // First get the old transaction to revert balance
    db.get("SELECT * FROM transactions WHERE id = ?", [id], (err, oldTx) => {
        if (err || !oldTx) return res.status(400).json({ error: "Transaction not found" });

        // Revert old balance
        const revertChange = oldTx.type === 'income' ? -oldTx.amount : oldTx.amount;
        db.run("UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?", [revertChange, oldTx.account_id], (err) => {
             if (err) return res.status(400).json({ error: err.message });

             db.run("DELETE FROM transactions WHERE id = ?", id, function(err) {
                 if (err) return res.status(400).json({ error: err.message });
                 res.json({ message: "deleted", changes: this.changes });
             });
        });
    });
});

// Transfer
app.post('/api/transfer', (req, res) => {
    let { from_account_id, to_account_id, amount, date, note } = req.body;
    amount = Math.round(parseFloat(amount) * 100) / 100; // Round to 2 decimal places
    
    if (!from_account_id || !to_account_id || !amount) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    // Deduct from source
    db.run("UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?", [amount, from_account_id], function(err) {
        if (err) return res.status(400).json({ error: err.message });
        
        // Add to destination
        db.run("UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?", [amount, to_account_id], function(err) {
             if (err) return res.status(400).json({ error: err.message });
             
             // Record transfer
             db.run("INSERT INTO transfers (from_account_id, to_account_id, amount, date, note) VALUES (?, ?, ?, ?, ?)", 
                 [from_account_id, to_account_id, amount, date, note], function(err) {
                 if (err) return res.status(400).json({ error: err.message });
                 res.json({ message: "Transfer successful", id: this.lastID });
             });
        });
    });
});

// Get all transfers
app.get('/api/transfers', (req, res) => {
    const sql = `
        SELECT t.*, 
               fa.name as from_account_name, fa.type as from_account_type,
               ta.name as to_account_name, ta.type as to_account_type,
               fu.name as from_user_name, tu.name as to_user_name
        FROM transfers t
        LEFT JOIN accounts fa ON t.from_account_id = fa.id
        LEFT JOIN accounts ta ON t.to_account_id = ta.id
        LEFT JOIN users fu ON fa.user_id = fu.id
        LEFT JOIN users tu ON ta.user_id = tu.id
        ORDER BY t.date DESC, t.id DESC
    `;
    db.all(sql, [], (err, rows) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: rows });
    });
});

// Get monthly stats
app.get('/api/stats/monthly', (req, res) => {
    const { month, user_id } = req.query; // YYYY-MM
    if (!month) return res.status(400).json({ error: "Month is required" });

    let sql = `
        SELECT 
            SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expense,
            SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income
        FROM transactions
        WHERE strftime('%Y-%m', date) = ?
    `;
    let params = [month];

    if (user_id) {
        sql += " AND user_id = ?";
        params.push(user_id);
    }

    db.get(sql, params, (err, row) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: row || { total_expense: 0, total_income: 0 } });
    });
});

// Get daily stats for calendar
app.get('/api/stats/daily', (req, res) => {
    const { month, user_id } = req.query; // YYYY-MM
    if (!month) return res.status(400).json({ error: "Month is required" });

    let sql = `
        SELECT 
            strftime('%Y-%m-%d', date) as date,
            SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as daily_expense,
            SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as daily_income
        FROM transactions
        WHERE strftime('%Y-%m', date) = ?
    `;
    let params = [month];

    if (user_id) {
        sql += " AND user_id = ?";
        params.push(user_id);
    }

    sql += " GROUP BY strftime('%Y-%m-%d', date)";

    db.all(sql, params, (err, rows) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ data: rows });
    });
});


// OCR Upload Endpoint
app.post('/api/ocr-upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
        
        let fileName = req.file.originalname || 'image';
        if (fileName.lastIndexOf('.') > 0) {
            fileName = fileName.substring(0, fileName.lastIndexOf('.'));
        }
        
        console.log(`\n[OCR] 收到图片上传: ${fileName}，正在调用本地 LMStudio 视觉模型...`);
        
        const base64Image = req.file.buffer.toString('base64');
        const mimeType = req.file.mimetype || 'image/jpeg';
        
        // Calculate exact dates to give clear instructions to the LLM
        const today = new Date();
        const todayStr = today.toISOString().split('T')[0];
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().split('T')[0];
        const currentYear = today.getFullYear();
        
        const prompt = `你是一个专业的账单识别助手。请从这张账单截图中提取所有的交易记录，并以严格的 JSON 数组格式返回。
要求：
1. 不要包含最上面的汇总信息（如总支出、总收入等），只提取每一笔单独的交易。
2. 每笔记录必须包含以下字段：
   - amount: 数字，金额绝对值。
   - type: 字符串，"expense"（支出） 或 "income"（收入）。
   - note: 字符串，商户名称或交易说明。
   - date: 字符串，交易时间，格式为 "YYYY-MM-DD HH:MM:00"。
     * 重要时间规则：
     * 如果图片中只写了“今天 HH:MM”，请将其替换为真实日期：“${todayStr} HH:MM:00”。
     * 如果图片中只写了“昨天 HH:MM”，请将其替换为真实日期：“${yesterdayStr} HH:MM:00”。
     * 如果图片中只有月和日（例如“4月26日 12:49”），请在前面补上当前年份，即：“${currentYear}-04-26 12:49:00”。

只返回 JSON 数组，不要包含任何 markdown 标记（如 \`\`\`json）和其他说明文字。

示例输出：
[
  {"amount": 5.00, "type": "expense", "note": "互联互通停车", "date": "2026-04-26 12:49:00"},
  {"amount": 125.00, "type": "expense", "note": "WL", "date": "${todayStr} 12:25:00"}
]`;

        const apiUrl = process.env.LMSTUDIO_API_URL || 'http://127.0.0.1:1234/v1/chat/completions';
        
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'local-model',
                messages: [
                    {
                        role: 'user',
                        content: [
                            { type: 'text', text: prompt },
                            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Image}` } }
                        ]
                    }
                ],
                temperature: 0.1
            })
        });

        if (!response.ok) {
            throw new Error(`LMStudio API 错误: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        let content = data.choices[0].message.content.trim();
        
        // 移除可能包含的 markdown 格式
        if (content.startsWith('```json')) {
            content = content.substring(7);
        } else if (content.startsWith('```')) {
            content = content.substring(3);
        }
        if (content.endsWith('```')) {
            content = content.substring(0, content.length - 3);
        }
        content = content.trim();

        let parsedTransactions;
        try {
            parsedTransactions = JSON.parse(content);
        } catch (err) {
            console.error('[OCR] 模型返回的 JSON 格式不正确:', content);
            throw new Error('解析模型返回的 JSON 失败');
        }
        
        const transactionsToSave = [];
        for (const tx of parsedTransactions) {
            const amount = parseFloat(tx.amount);
            if (isNaN(amount) || amount === 0) continue;
            
            const type = tx.type === 'income' ? 'income' : 'expense';
            let note = tx.note || fileName;
            
            let date = tx.date || new Date().toISOString().split('T')[0] + ' 00:00:00';
            
            transactionsToSave.push({ amount: Math.abs(amount), type, note, date });
        }

        console.log(`[OCR] 数据解析完毕！共提取 ${transactionsToSave.length} 笔交易，正在写入数据库并进行去重...`);
        
        // Log extracted transactions for debugging
        transactionsToSave.forEach((t, idx) => {
            console.log(`      [${idx+1}] ${t.note} | ${t.type === 'income' ? '+' : '-'}${t.amount} | ${t.date}`);
        });

        if (transactionsToSave.length === 0) {
            console.log(`[OCR] 结束：未在图片中识别到任何有效交易记录。\n`);
            return res.json({ success: false, message: '未在图片中识别到任何交易记录' });
        }
        
        // Ensure category exists
        const categoryId = await new Promise((resolve, reject) => {
            db.get("SELECT id FROM categories WHERE name = '识图记账'", (err, row) => {
                if (err) return reject(err);
                if (row) return resolve(row.id);
                
                db.run("INSERT INTO categories (name, type, icon) VALUES ('识图记账', 'expense', '📷')", function(err) {
                    if (err) return reject(err);
                    resolve(this.lastID);
                });
            });
        });
        
        // Get user & account (default to '招行信用卡' for OCR)
        const { userId, accountId } = await new Promise((resolve, reject) => {
            db.get("SELECT id FROM users ORDER BY id ASC LIMIT 1", (err, user) => {
                if (err || !user) return resolve({ userId: 1, accountId: 1 });
                
                const currentUserId = user.id;
                // First try to find "招行信用卡" for this user
                db.get("SELECT id FROM accounts WHERE user_id = ? AND name = '招行信用卡'", [currentUserId], (err, acc) => {
                    if (acc) {
                        resolve({ userId: currentUserId, accountId: acc.id });
                    } else {
                        // If it doesn't exist, create it
                        db.run("INSERT INTO accounts (name, type, balance, user_id) VALUES ('招行信用卡', 'credit', 0, ?)", [currentUserId], function(insertErr) {
                            if (insertErr) {
                                // Fallback to first account if insertion fails
                                db.get("SELECT id FROM accounts WHERE user_id = ? ORDER BY id ASC LIMIT 1", [currentUserId], (err, firstAcc) => {
                                    resolve({ userId: currentUserId, accountId: firstAcc ? firstAcc.id : 1 });
                                });
                            } else {
                                resolve({ userId: currentUserId, accountId: this.lastID });
                            }
                        });
                    }
                });
            });
        });
        
        let successCount = 0;
        let duplicateCount = 0;
        
        console.log(`[OCR] 准备写入 - 分类ID: ${categoryId}, 用户ID: ${userId}, 账户ID: ${accountId}`);
        
        for (const tx of transactionsToSave) {
            const isDup = await new Promise((resolve) => {
                // Same amount, same note, same date (up to minute precision)
                const datePrefix = tx.date.substring(0, 16); // "YYYY-MM-DD HH:MM"
                db.get("SELECT id FROM transactions WHERE amount = ? AND note = ? AND date LIKE ?", 
                    [tx.amount, tx.note, `${datePrefix}%`], 
                    (err, row) => {
                        if (err) console.error('[OCR] 查询去重失败:', err.message);
                        resolve(!!row);
                    });
            });
            
            if (isDup) {
                console.log(`[OCR] 跳过重复记录: ${tx.note} - ￥${tx.amount} (${tx.date})`);
                duplicateCount++;
                continue;
            }
            
            await new Promise((resolve) => {
                db.run("INSERT INTO transactions (amount, type, category_id, account_id, user_id, date, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    [tx.amount, tx.type, categoryId, accountId, userId, tx.date, tx.note],
                    function(err) {
                        if (!err) {
                            console.log(`[OCR] 成功写入: ${tx.note} - ￥${tx.amount} (${tx.date})`);
                            const balanceChange = tx.type === 'income' ? tx.amount : -tx.amount;
                            db.run("UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?", [balanceChange, accountId], (updateErr) => {
                                if (updateErr) {
                                    console.error('[OCR] 更新账户余额失败:', updateErr.message);
                                }
                                successCount++;
                                resolve();
                            });
                        } else {
                            console.error(`[OCR] 写入交易记录失败 [金额:${tx.amount} 日期:${tx.date}]:`, err.message);
                            resolve();
                        }
                    });
            });
        }
        
        console.log(`[OCR] 处理成功完成！`);
        console.log(`      - 总计识别: ${transactionsToSave.length} 笔`);
        console.log(`      - 成功导入: ${successCount} 笔`);
        console.log(`      - 跳过重复: ${duplicateCount} 笔\n`);
        
        res.json({ 
            success: true, 
            successCount, 
            duplicateCount, 
            totalRecognized: transactionsToSave.length 
        });
        
    } catch (e) {
        console.error('\n[OCR] 识别过程发生异常:', e);
        res.status(500).json({ error: 'OCR Processing Failed' });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on http://0.0.0.0:${PORT}`);
});
