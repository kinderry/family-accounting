const { createApp, ref, computed, onMounted, watch } = Vue;

createApp({
    setup() {
        const currentTab = ref('home');
        const showAddModal = ref(false);
        const showBudgetModal = ref(false);
        const showUserModal = ref(false);
        const showHistoryModal = ref(false);
        const showCategoryModal = ref(false);
        const showAccountModal = ref(false);
        const currentDate = ref(new Date());
        
        // Data
        const users = ref([]);
        const accounts = ref([]);
        const categories = ref([]);
        const transactions = ref([]);
        const recentTransactions = ref([]);
        const monthlyStats = ref({ total_expense: 0, total_income: 0 });
        const dailyStats = ref([]);
        const monthlyBudget = ref(0);

        // Form
        const newTransaction = ref({
            amount: '',
            type: 'expense',
            category_id: 1,
            account_id: 1,
            user_id: 1,
            date: new Date().toISOString().split('T')[0],
            note: ''
        });

        const newBudget = ref('');
        const newUser = ref({ name: '', avatar: '👤' });
        const editingUserId = ref(null);
        
        const newCategory = ref({ name: '', type: 'expense', icon: '📝' });
        const editingCategoryId = ref(null);

        const newAccount = ref({ name: '', type: 'cash', balance: 0, user_id: '' });
        const editingAccountId = ref(null);
        const assetSelectedUser = ref('');
        const transferHistory = ref([]); // Transfer History
        const showTransferHistoryModal = ref(false);

        // Transfer
        const showTransferModal = ref(false);
        const newTransfer = ref({
            from_user_id: '',
            from_account_id: '',
            to_user_id: '',
            to_account_id: '',
            amount: '',
            date: new Date().toISOString().split('T')[0],
            note: ''
        });

        // Preset Icons
        const availableAvatars = ['👨', '👩', '👴', '👵', '👦', '👧', '👶', '🧑', '👱', '🧔', '😸', '🐶'];
        
        const availableExpenseIcons = [
            '📝', '🛒', '🚗', '🍽️', '🏠', '👗', '🎁', '💊', '✈️', '🎮', 
            '📱', '💻', '🚌', '🎫', '🎓', '🏥', '🔧', '🧸', '👶', '🐶', 
            '🍜', '🍷', '🏋️', '🎬', '🎤', '🛁', '🤡',
            // Added common icons
            '🤝', '☕', '🍻', '🚇', '🚄', '⛽', '🅿️', '💇', '💄', '🧴',
            '🐾', '🐱', '🪴', '💐', '📚', '🖊️', '🎸', '🎨', '📸', '🎟️',
            '🎾', '🏊', '🚴', '⛷️', '🏥', '🦷', '👓', '💊', '🩹', '🧻',
            '🧹', '🧼', '🧽', '💡', '🔌', '💧', '🔥', '🗑️', '📦', '🛒'
        ];
        const availableIncomeIcons = ['💰', '🏦', '🧧', '📈', '💎', '💵', '🪙', '💸', '🤑', '🏧', '🤲', '🎁', '🏠', '🚗'];
        
        const availableCategoryIcons = computed(() => {
            return newCategory.value.type === 'expense' ? availableExpenseIcons : availableIncomeIcons;
        });

        const accountTypes = [
            { type: 'cash', label: '现金', icon: 'fa-money-bill-wave' },
            { type: 'bank', label: '银行卡', icon: 'fa-university' },
            { type: 'alipay', label: '支付宝', icon: 'fa-alipay' },
            { type: 'wechat', label: '微信', icon: 'fa-weixin' },
            { type: 'stock', label: '股票基金', icon: 'fa-chart-line' },
            { type: 'credit', label: '信用卡', icon: 'fa-credit-card' }
        ];

        // Calendar
        const selectedDate = ref(new Date().toISOString().split('T')[0]);
        const calendarDays = ref([]);
        const selectedUser = ref(''); // '' means all users

        // Report
        const showReportModal = ref(false);
        const reportStartMonthStr = ref('');
        const reportEndMonthStr = ref('');
        const reportType = ref('expense');
        const reportData = ref([]);
        const reportTotalAmount = ref(0);
        let reportChart = null;
        
        // Toast
        const toast = ref({ show: false, message: '', type: 'info', loading: false });
        let toastTimeout = null;
        
        const showToast = (message, type = 'info', loading = false, duration = 3000) => {
            if (toastTimeout) clearTimeout(toastTimeout);
            
            toast.value = { show: true, message, type, loading };
            if (!loading) {
                toastTimeout = setTimeout(() => {
                    toast.value.show = false;
                }, duration);
            }
        };
        const hideToast = () => {
            toast.value.show = false;
            if (toastTimeout) clearTimeout(toastTimeout);
        };
        
        // Category Details
        const showCategoryDetailsModal = ref(false);
        const selectedCategoryDetails = ref(null);
        const categoryDetailsTransactions = ref([]);

        // Computed
        const currentYear = computed(() => currentDate.value.getFullYear());
        const currentMonth = computed(() => currentDate.value.getMonth() + 1);
        const currentMonthStr = computed({
            get: () => {
                const year = currentDate.value.getFullYear();
                const month = String(currentDate.value.getMonth() + 1).padStart(2, '0');
                return `${year}-${month}`;
            },
            set: (val) => {
                if (val) {
                    const [y, m] = val.split('-');
                    currentDate.value = new Date(parseInt(y), parseInt(m) - 1, 1);
                }
            }
        });
        
        watch(currentDate, () => {
            fetchMonthData();
        });

        watch(selectedUser, () => {
            fetchMonthData();
        });

        watch(() => newTransaction.value.user_id, (newUserId) => {
            if (!newUserId) return;
            const userAccounts = accounts.value.filter(a => a.user_id == newUserId);
            // If current account is not in the new user's account list, select the first one
            const currentAccountValid = userAccounts.find(a => a.id == newTransaction.value.account_id);
            if (!currentAccountValid && userAccounts.length > 0) {
                newTransaction.value.account_id = userAccounts[0].id;
            }
        });

        const groupedTransactions = computed(() => {
            const groups = {};
            transactions.value.forEach(t => {
                const date = t.date.split(' ')[0];
                if (!groups[date]) {
                    groups[date] = { list: [], dailyExpense: 0, dailyIncome: 0 };
                }
                groups[date].list.push(t);
                if (t.type === 'expense') groups[date].dailyExpense += t.amount;
                else groups[date].dailyIncome += t.amount;
            });
            return groups;
        });

        const recentGroupedTransactions = computed(() => {
            const groups = {};
            recentTransactions.value.forEach(t => {
                const date = t.date.split(' ')[0];
                if (!groups[date]) {
                    groups[date] = { list: [], dailyExpense: 0, dailyIncome: 0 };
                }
                groups[date].list.push(t);
                if (t.type === 'expense') groups[date].dailyExpense += t.amount;
                else groups[date].dailyIncome += t.amount;
            });
            return groups;
        });

        const selectedDateTransactions = computed(() => {
             return transactions.value.filter(t => t.date.startsWith(selectedDate.value));
        });

        const selectedDateStats = computed(() => {
            const txs = selectedDateTransactions.value;
            const expense = txs.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
            const income = txs.filter(t => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
            return { expense, income };
        });

        const filteredAccounts = computed(() => {
            if (!selectedUser.value) return accounts.value;
            return accounts.value.filter(a => a.user_id == selectedUser.value);
        });

        const assetFilteredAccounts = computed(() => {
            let list = accounts.value;
            if (assetSelectedUser.value) {
                list = list.filter(a => a.user_id == assetSelectedUser.value);
            }
            return list.slice().sort((a, b) => {
                if (a.type === 'stock' && b.type !== 'stock') return -1;
                if (a.type !== 'stock' && b.type === 'stock') return 1;
                return 0;
            });
        });
        
        const totalAssets = computed(() => {
            return assetFilteredAccounts.value.reduce((sum, acc) => sum + acc.balance, 0);
        });

        const usersStats = computed(() => {
            return users.value.map(u => {
                const uAccounts = accounts.value.filter(a => a.user_id === u.id);
                const uAssets = uAccounts.reduce((sum, a) => sum + a.balance, 0);
                const uExpense = transactions.value
                    .filter(t => t.user_id === u.id && t.type === 'expense')
                    .reduce((sum, t) => sum + t.amount, 0);
                return { ...u, assets: uAssets, expense: uExpense };
            });
        });

        const daysSinceStart = computed(() => {
             // Mock start date
             const start = new Date('2026-02-25');
             const diff = new Date() - start;
             const days = Math.floor(diff / (1000 * 60 * 60 * 24));
             return days >= 0 ? days + 1 : 0; // Include today
        });

        const budgetPercentage = computed(() => {
             if (monthlyBudget.value <= 0) return monthlyStats.value.total_expense > 0 ? 100 : 0;
             const p = (monthlyStats.value.total_expense / monthlyBudget.value) * 100;
             return Math.min(100, Math.round(p));
        });

        const availableAccounts = computed(() => {
            if (!newTransaction.value.user_id) return accounts.value.filter(a => a.type !== 'stock');
            return accounts.value.filter(a => a.user_id == newTransaction.value.user_id && a.type !== 'stock');
        });

        const transferFromAccounts = computed(() => {
            if (!newTransfer.value.from_user_id) return [];
            return accounts.value.filter(a => a.user_id == newTransfer.value.from_user_id && a.type !== 'stock');
        });

        const transferToAccounts = computed(() => {
            if (!newTransfer.value.to_user_id) return [];
            return accounts.value.filter(a => a.user_id == newTransfer.value.to_user_id && a.type !== 'stock');
        });

        // Methods
        const formatMoney = (val) => {
            return parseFloat(val).toFixed(2);
        };

        const formatDate = (dateStr) => {
            const d = new Date(dateStr);
            const today = new Date();
            if (d.toDateString() === today.toDateString()) return `今天 ${d.getMonth()+1}月${d.getDate()}日`;
            const yesterday = new Date(today);
            yesterday.setDate(today.getDate() - 1);
            if (d.toDateString() === yesterday.toDateString()) return `昨天 ${d.getMonth()+1}月${d.getDate()}日`;
            
            const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
            return `${d.getMonth()+1}月${d.getDate()}日 ${weekDays[d.getDay()]}`;
        };

        const formatTime = (dateStr) => {
            if (!dateStr) return '';
            const parts = dateStr.split(' ');
            if (parts.length > 1) {
                return parts[1].substring(0, 5);
            }
            return '00:00';
        };

        const isToday = (dateStr) => {
            const today = new Date().toISOString().split('T')[0];
            return dateStr === today;
        };
        
        const getAccountIcon = (type) => {
             const map = {
                 'wechat': 'fa-weixin text-green-500',
                 'alipay': 'fa-alipay text-blue-400',
                 'bank': 'fa-university text-blue-500',
                 'cash': 'fa-money-bill-wave text-green-500',
                 'stock': 'fa-chart-line text-red-500'
             };
             return map[type] || 'fa-wallet text-gray-500';
        };

        const fetchTransferHistory = async () => {
            try {
                const res = await fetch('/api/transfers').then(r => r.json());
                transferHistory.value = res.data;
            } catch (e) {
                console.error("Fetch transfers error", e);
            }
        };
        
        const openTransferHistory = () => {
            showTransferHistoryModal.value = true;
            fetchTransferHistory();
        };

        // API Calls
        const fetchInitialData = async () => {
            try {
                const [uRes, aRes, cRes] = await Promise.all([
                    fetch('/api/users').then(r => r.json()),
                    fetch('/api/accounts').then(r => r.json()),
                    fetch('/api/categories').then(r => r.json())
                ]);
                users.value = uRes.data;
                accounts.value = aRes.data;
                categories.value = cRes.data;
                
                // Set default form values
                if (users.value.length > 0) newTransaction.value.user_id = users.value[0].id;
                if (accounts.value.length > 0) newTransaction.value.account_id = accounts.value[0].id;
                if (categories.value.length > 0) newTransaction.value.category_id = categories.value[0].id;

            } catch (e) {
                console.error("Init data error", e);
            }
        };

        const fetchMonthData = async () => {
            try {
                const month = currentMonthStr.value;
                let query = `?month=${month}`;
                if (selectedUser.value) query += `&user_id=${selectedUser.value}`;
                
                let recentQuery = `?recent_days=7`;
                if (selectedUser.value) recentQuery += `&user_id=${selectedUser.value}`;

                const [statsRes, dailyRes, txRes, budgetRes, recentRes] = await Promise.all([
                    fetch(`/api/stats/monthly${query}`).then(r => r.json()),
                    fetch(`/api/stats/daily${query}`).then(r => r.json()),
                    fetch(`/api/transactions${query}`).then(r => r.json()),
                    fetch(`/api/budget?month=${month}`).then(r => r.json()),
                    fetch(`/api/transactions${recentQuery}`).then(r => r.json())
                ]);
                
                monthlyStats.value = statsRes.data;
                dailyStats.value = dailyRes.data;
                transactions.value = txRes.data;
                recentTransactions.value = recentRes.data;
                monthlyBudget.value = budgetRes.data?.amount || 2500; // Default 2500 if 0 for demo
                
                generateCalendar();
            } catch (e) {
                console.error("Month data error", e);
            }
        };

        const generateCalendar = () => {
            const year = currentDate.value.getFullYear();
            const month = currentDate.value.getMonth();
            
            const firstDay = new Date(year, month, 1);
            const lastDay = new Date(year, month + 1, 0);
            
            const daysInMonth = lastDay.getDate();
            const startDayOfWeek = firstDay.getDay(); // 0 is Sunday
            
            const days = [];
            
            // Previous month padding
            for (let i = 0; i < startDayOfWeek; i++) {
                days.push({ day: '', date: '', isCurrentMonth: false });
            }
            
            // Current month days
            for (let i = 1; i <= daysInMonth; i++) {
                const dateStr = `${year}-${String(month+1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
                const dailyStat = dailyStats.value.find(s => s.date === dateStr);
                days.push({
                    day: i,
                    date: dateStr,
                    isCurrentMonth: true,
                    expense: dailyStat ? dailyStat.daily_expense : 0,
                    income: dailyStat ? dailyStat.daily_income : 0
                });
            }
            
            calendarDays.value = days;
        };

        const prevMonth = () => {
            currentDate.value = new Date(currentDate.value.getFullYear(), currentDate.value.getMonth() - 1, 1);
        };
        
        const nextMonth = () => {
            currentDate.value = new Date(currentDate.value.getFullYear(), currentDate.value.getMonth() + 1, 1);
        };

        const selectDate = (date) => {
            if (!date) return;
            selectedDate.value = date;
        };

        // Calculator
        const showCalculator = ref(false);
        const calcDisplay = ref('');
        let calcJustEvaluated = false;
        const calcTarget = ref('transaction'); // 'transaction' or 'account'

        const openCalculator = (target, initialValue = '') => {
            calcTarget.value = target;
            calcDisplay.value = initialValue !== null && initialValue !== undefined ? initialValue.toString() : '';
            calcJustEvaluated = false;
            showCalculator.value = true;
        };

        const closeCalculator = () => {
            if (calcDisplay.value && !isNaN(parseFloat(calcDisplay.value))) {
                if (calcTarget.value === 'transaction') {
                    newTransaction.value.amount = parseFloat(calcDisplay.value);
                } else if (calcTarget.value === 'account') {
                    newAccount.value.balance = parseFloat(calcDisplay.value);
                }
            }
            showCalculator.value = false;
        };

        const calcInput = (val) => {
            if (val === 'C') {
                calcDisplay.value = '';
                return;
            }
            if (calcJustEvaluated && !['+', '-'].includes(val)) {
                calcDisplay.value = '';
                calcJustEvaluated = false;
            }
            if (['+', '-'].includes(val)) {
                calcJustEvaluated = false;
            }
            calcDisplay.value += val;
        };

        const calcOp = (op) => {
            calcJustEvaluated = false;
            if (calcDisplay.value === '' && op === '-') {
                calcDisplay.value = '-';
                return;
            }
            if (calcDisplay.value !== '' && !['+', '-'].includes(calcDisplay.value.slice(-1))) {
                calcDisplay.value += op;
            }
        };

        const calcDelete = () => {
            if (calcDisplay.value.length > 0) {
                calcDisplay.value = calcDisplay.value.slice(0, -1);
            }
        };

        const calcEval = () => {
            try {
                if (!calcDisplay.value) return;
                // Basic validation
                if (!/^[0-9+\-.]+$/.test(calcDisplay.value)) return;
                
                // Use Function to evaluate simple math safely
                const result = new Function('return ' + calcDisplay.value)();
                if (!isNaN(result)) {
                    calcDisplay.value = Number(result.toFixed(2)).toString();
                    if (calcTarget.value === 'transaction') {
                        newTransaction.value.amount = parseFloat(calcDisplay.value);
                    } else if (calcTarget.value === 'account') {
                        newAccount.value.balance = parseFloat(calcDisplay.value);
                    }
                    calcJustEvaluated = true;
                    showCalculator.value = false;
                }
            } catch (e) {
                console.error("Calculator error", e);
                calcDisplay.value = '';
            }
        };

        const handleKeydown = (e) => {
            if (!showCalculator.value) return;
            
            const key = e.key;
            if (/[0-9.]/.test(key)) {
                e.preventDefault();
                calcInput(key);
            } else if (['+', '-'].includes(key)) {
                e.preventDefault();
                calcOp(key);
            } else if (key === 'Backspace') {
                e.preventDefault();
                calcDelete();
            } else if (key === 'Enter' || key === '=') {
                e.preventDefault();
                calcEval();
            } else if (key === 'Escape' || key.toLowerCase() === 'c') {
                e.preventDefault();
                calcInput('C');
            }
        };

        watch(showCalculator, (newVal) => {
            if (newVal) {
                window.addEventListener('keydown', handleKeydown);
            } else {
                window.removeEventListener('keydown', handleKeydown);
            }
        });

        const openAddModal = () => {
            showAddModal.value = true;
            newTransaction.value = {
                amount: '',
                type: 'expense',
                category_id: categories.value[0]?.id || 1,
                account_id: accounts.value[0]?.id || 1,
                user_id: users.value[0]?.id || 1,
                date: new Date().toISOString().split('T')[0],
                note: ''
            };
            editingTransactionId.value = null;
            openCalculator('transaction', ''); // Auto open calculator
        };

        const editingTransactionId = ref(null);

        const openEditTransaction = (tx) => {
            newTransaction.value = {
                amount: tx.amount,
                type: tx.type,
                category_id: tx.category_id,
                account_id: tx.account_id,
                user_id: tx.user_id,
                date: tx.date.split(' ')[0],
                note: tx.note || ''
            };
            calcTarget.value = 'transaction';
            calcDisplay.value = tx.amount.toString();
            showCalculator.value = false;
            editingTransactionId.value = tx.id;
            
            // Close other modals if they are open to prevent z-index issues
            showHistoryModal.value = false;
            showCategoryDetailsModal.value = false;
            showReportModal.value = false;
            
            showAddModal.value = true;
        };

        const deleteTransaction = async () => {
             if (!editingTransactionId.value || !confirm('确定删除该账单吗？')) return;
             try {
                const res = await fetch(`/api/transactions/${editingTransactionId.value}`, { method: 'DELETE' });
                if (res.ok) {
                    showAddModal.value = false;
                    await fetchMonthData();
                    const aRes = await fetch('/api/accounts').then(r => r.json());
                    accounts.value = aRes.data;
                } else {
                    alert('删除失败');
                }
             } catch (e) { console.error(e); }
        };

        const submitTransaction = async () => {
            // Ensure calculation is evaluated if user didn't press =
            if (calcDisplay.value && showCalculator.value) {
                calcEval();
            }
            if (!newTransaction.value.amount) return alert('请输入金额');
            
            const tx = { ...newTransaction.value };
            if (tx.date.indexOf(' ') === -1) {
                const now = new Date();
                const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
                tx.date = `${tx.date} ${timeStr}`;
            }

            try {
                let url = '/api/transactions';
                let method = 'POST';
                if (editingTransactionId.value) {
                    url = `/api/transactions/${editingTransactionId.value}`;
                    method = 'PUT';
                }

                const res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(tx)
                });
                
                if (res.ok) {
                    showAddModal.value = false;
                    newTransaction.value.amount = '';
                    newTransaction.value.note = '';
                    await fetchMonthData();
                    // Update assets
                    const aRes = await fetch('/api/accounts').then(r => r.json());
                    accounts.value = aRes.data;
                } else {
                    alert('保存失败');
                }
            } catch (e) {
                console.error(e);
                alert('保存出错');
            }
        };

        const openBudgetModal = () => {
            newBudget.value = monthlyBudget.value;
            showBudgetModal.value = true;
        };

        const saveBudget = async () => {
            try {
                const res = await fetch('/api/budget', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ month: currentMonthStr.value, amount: newBudget.value })
                });
                if (res.ok) {
                    monthlyBudget.value = newBudget.value;
                    showBudgetModal.value = false;
                }
            } catch (e) {
                console.error(e);
            }
        };

        const openUserModal = () => {
            newUser.value = { name: '', avatar: '👤' };
            editingUserId.value = null;
            showUserModal.value = true;
        };

        const editUser = (user) => {
            newUser.value = { name: user.name, avatar: user.avatar };
            editingUserId.value = user.id;
        };

        const cancelEdit = () => {
             newUser.value = { name: '', avatar: '👤' };
             editingUserId.value = null;
        };

        const addUser = async () => {
            if (!newUser.value.name) return;
            try {
                let url = '/api/users';
                let method = 'POST';
                if (editingUserId.value) {
                    url = `/api/users/${editingUserId.value}`;
                    method = 'PUT';
                }

                const res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newUser.value)
                });
                if (res.ok) {
                    newUser.value = { name: '', avatar: '👤' };
                    editingUserId.value = null;
                    fetchInitialData(); // Refresh users
                }
            } catch (e) {
                console.error(e);
            }
        };

        const deleteUser = async (id) => {
            if (!confirm('确定删除该成员吗？')) return;
            try {
                const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
                if (res.ok) {
                    fetchInitialData(); // Refresh users
                }
            } catch (e) {
                console.error(e);
            }
        };

        const openHistoryModal = () => {
            showHistoryModal.value = true;
        };

        // Category Management
        const openCategoryModal = () => {
            newCategory.value = { name: '', type: 'expense', icon: '📝' };
            editingCategoryId.value = null;
            showCategoryModal.value = true;
        };

        const editCategory = (cat) => {
            newCategory.value = { ...cat };
            editingCategoryId.value = cat.id;
        };

        const cancelCategoryEdit = () => {
            newCategory.value = { name: '', type: 'expense', icon: '📝' };
            editingCategoryId.value = null;
        };

        const saveCategory = async () => {
            if (!newCategory.value.name) return;
            try {
                let url = '/api/categories';
                let method = 'POST';
                if (editingCategoryId.value) {
                    url = `/api/categories/${editingCategoryId.value}`;
                    method = 'PUT';
                }
                
                const res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newCategory.value)
                });
                if (res.ok) {
                    newCategory.value = { name: '', type: 'expense', icon: '📝' };
                    editingCategoryId.value = null;
                    // Refresh categories
                    const cRes = await fetch('/api/categories').then(r => r.json());
                    categories.value = cRes.data;
                }
            } catch (e) { console.error(e); }
        };

        const deleteCategory = async (id) => {
            if (!confirm('确定删除该分类吗？')) return;
            try {
                const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
                if (res.ok) {
                    const cRes = await fetch('/api/categories').then(r => r.json());
                    categories.value = cRes.data;
                }
            } catch (e) { console.error(e); }
        };

        // Account Management
        const openAccountModal = () => {
            newAccount.value = { name: '', type: 'cash', balance: 0, principal: 0, user_id: users.value[0]?.id || '' };
            editingAccountId.value = null;
            showAccountModal.value = true;
            showCalculator.value = false;
        };

        const editAccount = (acc) => {
            newAccount.value = { ...acc, principal: acc.principal || 0 };
            editingAccountId.value = acc.id;
            showAccountModal.value = true;
            showCalculator.value = false;
        };

        const cancelAccountEdit = () => {
            newAccount.value = { name: '', type: 'cash', balance: 0, principal: 0, user_id: users.value[0]?.id || '' };
            editingAccountId.value = null;
        };

        const saveAccount = async () => {
            if (calcDisplay.value && showCalculator.value && calcTarget.value === 'account') {
                calcEval();
            }
            if (!newAccount.value.name) return alert('请输入账户名称');
            if (newAccount.value.balance === '') newAccount.value.balance = 0;
            try {
                let url = '/api/accounts';
                let method = 'POST';
                if (editingAccountId.value) {
                    url = `/api/accounts/${editingAccountId.value}`;
                    method = 'PUT';
                }
                
                const res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newAccount.value)
                });
                if (res.ok) {
                    newAccount.value = { name: '', type: 'cash', balance: 0, user_id: users.value[0]?.id || '' };
                    editingAccountId.value = null;
                    // Refresh accounts
                    const aRes = await fetch('/api/accounts').then(r => r.json());
                    accounts.value = aRes.data;
                }
            } catch (e) { console.error(e); }
        };

        const deleteAccount = async (id) => {
            if (!confirm('确定删除该账户吗？')) return;
            try {
                const res = await fetch(`/api/accounts/${id}`, { method: 'DELETE' });
                if (res.ok) {
                    const aRes = await fetch('/api/accounts').then(r => r.json());
                    accounts.value = aRes.data;
                }
            } catch (e) { console.error(e); }
        };

        const openTransferModal = () => {
            if (accounts.value.length < 2) {
                alert('至少需要两个账户才能转账');
                return;
            }
            const defaultUser = users.value[0]?.id;
            newTransfer.value = {
                from_user_id: defaultUser,
                from_account_id: '',
                to_user_id: defaultUser,
                to_account_id: '',
                amount: '',
                date: new Date().toISOString().split('T')[0],
                note: ''
            };
            showTransferModal.value = true;
        };

        const submitTransfer = async () => {
             if (!newTransfer.value.amount || newTransfer.value.amount <= 0) {
                 alert('请输入有效的金额');
                 return;
             }
             if (newTransfer.value.from_account_id == newTransfer.value.to_account_id) {
                 alert('转出和转入账户不能相同');
                 return;
             }
             
             try {
                 const res = await fetch('/api/transfer', {
                     method: 'POST',
                     headers: { 'Content-Type': 'application/json' },
                     body: JSON.stringify(newTransfer.value)
                 });
                 
                 if (res.ok) {
                     showTransferModal.value = false;
                     // Refresh accounts
                     const aRes = await fetch('/api/accounts').then(r => r.json());
                     accounts.value = aRes.data;
                 } else {
                     alert('转账失败');
                 }
             } catch (e) {
                 console.error(e);
                 alert('转账出错');
             }
        };

        // Report
        const reportSelectedUser = ref('');
        const openReportModal = () => {
            const defaultMonth = currentMonthStr.value || new Date().toISOString().slice(0, 7);
            reportStartMonthStr.value = defaultMonth;
            reportEndMonthStr.value = defaultMonth;
            reportType.value = 'expense';
            reportSelectedUser.value = ''; // default to all
            showReportModal.value = true;
            fetchReportData();
        };

        const fetchReportData = async () => {
            try {
                // Ensure end month is not before start month
                if (reportStartMonthStr.value > reportEndMonthStr.value) {
                    reportEndMonthStr.value = reportStartMonthStr.value;
                }

                let url = `/api/transactions?start_month=${reportStartMonthStr.value}&end_month=${reportEndMonthStr.value}`;
                if (reportSelectedUser.value) {
                    url += `&user_id=${reportSelectedUser.value}`;
                }
                const res = await fetch(url);
                const data = await res.json();
                const txs = data.data.filter(t => t.type === reportType.value);
                
                // Aggregate by category
                const catMap = {};
                let total = 0;
                
                txs.forEach(t => {
                    if (!catMap[t.category_id]) {
                        catMap[t.category_id] = {
                            category_id: t.category_id,
                            category_name: t.category_name,
                            category_icon: t.category_icon || '📝',
                            amount: 0,
                            color: generateColor(t.category_id)
                        };
                    }
                    catMap[t.category_id].amount += t.amount;
                    total += t.amount;
                });
                
                reportTotalAmount.value = Math.round(total * 100) / 100;
                
                const list = Object.values(catMap).sort((a, b) => b.amount - a.amount);
                list.forEach((item, index) => {
                    item.amount = Math.round(item.amount * 100) / 100;
                    item.percentage = total > 0 ? Math.round((item.amount / total) * 100) : 0;
                    item.color = generateColor(index); // Assign color based on sorted index
                });
                
                reportData.value = list;
                renderChart();
                
            } catch (e) {
                console.error("Fetch report error", e);
            }
        };

        const generateColor = (id) => {
            // Updated color palette: Removed light/pastel colors (like gray #E7E9ED, light yellow) 
            // and added darker/bolder colors to ensure white text is visible.
            const colors = [
                '#FF6384', // Red
                '#36A2EB', // Blue
                '#FF9F40', // Orange
                '#4BC0C0', // Teal
                '#9966FF', // Purple
                '#F44336', // Bright Red
                '#9C27B0', // Deep Purple
                '#3F51B5', // Indigo
                '#009688', // Teal Dark
                '#E91E63', // Pink
                '#795548', // Brown
                '#607D8B'  // Blue Grey (Dark enough)
            ];
            return colors[id % colors.length];
        };

        const renderChart = () => {
            if (!showReportModal.value) return;
            
            // Wait for DOM
            setTimeout(() => {
                const ctx = document.getElementById('reportChart');
                if (!ctx) return;
                
                if (reportChart) {
                    reportChart.destroy();
                }
                
                const data = reportData.value;
                if (data.length === 0) return;

                reportChart = new Chart(ctx, {
                    type: 'doughnut',
                    data: {
                        labels: data.map(d => d.category_name),
                        datasets: [{
                            data: data.map(d => d.amount),
                            backgroundColor: data.map(d => d.color),
                            borderWidth: 0
                        }]
                    },
                    plugins: [ChartDataLabels],
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '60%',
                        plugins: {
                            legend: {
                                display: false
                            },
                            datalabels: {
                                color: '#fff',
                                font: {
                                    weight: 'bold',
                                    size: 10
                                },
                                formatter: (value, ctx) => {
                                    let sum = 0;
                                    let dataArr = ctx.chart.data.datasets[0].data;
                                    dataArr.map(data => {
                                        sum += data;
                                    });
                                    let percentage = (value * 100 / sum).toFixed(0) + "%";
                                    // Only show if percentage > 5% to avoid clutter
                                    if ((value * 100 / sum) < 5) return '';
                                    return Number(value).toFixed(2) + '\n' + percentage;
                                }
                            }
                        }
                    }
                });
            }, 100);
        };

        watch([reportStartMonthStr, reportEndMonthStr, reportSelectedUser], () => {
            if (showReportModal.value) {
                fetchReportData();
            }
            if (showCategoryDetailsModal.value && selectedCategoryDetails.value) {
                fetchCategoryDetails(selectedCategoryDetails.value);
            }
        });

        const openCategoryDetails = (categoryItem) => {
            selectedCategoryDetails.value = categoryItem;
            showCategoryDetailsModal.value = true;
            fetchCategoryDetails(categoryItem);
        };
        
        const fetchCategoryDetails = async (categoryItem) => {
            try {
                let url = `/api/transactions?start_month=${reportStartMonthStr.value}&end_month=${reportEndMonthStr.value}`;
                if (reportSelectedUser.value) {
                    url += `&user_id=${reportSelectedUser.value}`;
                }
                const res = await fetch(url);
                const data = await res.json();
                categoryDetailsTransactions.value = data.data.filter(t => t.category_id === categoryItem.category_id && t.type === reportType.value);
            } catch (e) {
                console.error("Fetch category details error", e);
            }
        };

        const handleImageUpload = async (event) => {
            const files = event.target.files;
            if (!files || files.length === 0) return;
            const file = files[0];

            showToast('已上传账单，正在云端识别并自动去重，请稍候...', 'info', true);
            
            try {
                const formData = new FormData();
                formData.append('file', file);
                
                const res = await fetch('/api/ocr-upload', {
                    method: 'POST',
                    body: formData
                });
                
                const data = await res.json();
                
                if (data.success) {
                    let msg = `识图记账完成！\n`;
                    msg += `共识别到 ${data.totalRecognized} 笔交易记录。\n`;
                    msg += `成功导入 ${data.successCount} 笔。`;
                    if (data.duplicateCount > 0) {
                        msg += `\n跳过 ${data.duplicateCount} 笔重复记录。`;
                    }
                    showToast(msg, 'success', false, 4000);
                    
                    await fetchMonthData();
                    const aRes = await fetch('/api/accounts').then(r => r.json());
                    accounts.value = aRes.data;
                } else {
                    showToast(data.message || '识图记账失败，请检查图片内容。', 'error', false, 4000);
                }
            } catch (e) {
                console.error("Upload Error", e);
                showToast('上传失败，请检查网络', 'error', false, 3000);
            }
            
            event.target.value = '';
        };

        // Watchers
        watch([currentDate, selectedUser], () => {
            fetchMonthData();
        });

        watch(currentTab, (newTab) => {
            if (newTab !== 'calendar') {
                selectedUser.value = '';
            }
        });

        // Init
        onMounted(() => {
            fetchInitialData();
            fetchMonthData();
        });

        return {
            currentTab,
            showAddModal,
            selectedUser,
            currentYear,
            currentMonth,
            monthlyStats,
            transactions,
            recentTransactions,
            groupedTransactions,
            recentGroupedTransactions,
            formatMoney,
            formatDate,
            formatTime,
            calendarDays,
            isToday,
            prevMonth,
            nextMonth,
            selectDate,
            selectedDate,
            selectedDateTransactions,
            selectedDateStats,
            totalAssets,
            accounts,
            filteredAccounts,
            assetSelectedUser,
            assetFilteredAccounts,
            transferFromAccounts,
            transferToAccounts,
            users,
            usersStats,
            daysSinceStart,
            budgetPercentage,
            availableAccounts,
            getAccountIcon,
            categories,
            newTransaction,
            newBudget,
            newUser,
            editingUserId,
            showBudgetModal,
            showUserModal,
            showHistoryModal,
            monthlyBudget,
            editingTransactionId,
            openEditTransaction,
            deleteTransaction,
            openBudgetModal,
            saveBudget,
            openUserModal,
            addUser,
            editUser,
            cancelEdit,
            deleteUser,
            openHistoryModal,
            openAddModal,
            submitTransaction,
            
            // Calculator
            showCalculator,
            calcDisplay,
            calcTarget,
            openCalculator,
            closeCalculator,
            calcInput,
            calcOp,
            calcDelete,
            calcEval,
            
            availableAvatars,
            availableCategoryIcons,
            accountTypes,
            
            // Category
            showCategoryModal,
            newCategory,
            editingCategoryId,
            openCategoryModal,
            editCategory,
            cancelCategoryEdit,
            saveCategory,
            deleteCategory,

            // Account
            showAccountModal,
            newAccount,
            editingAccountId,
            openAccountModal,
            editAccount,
            cancelAccountEdit,
            saveAccount,
            deleteAccount,
            showTransferModal,
            newTransfer,
            openTransferModal,
            submitTransfer,

            // Report
            showReportModal,
            reportSelectedUser,
            reportStartMonthStr,
            reportEndMonthStr,
            reportType,
            reportData,
            reportTotalAmount,
            openReportModal,
            fetchReportData,
            
            // Category Details
            showCategoryDetailsModal,
            selectedCategoryDetails,
            categoryDetailsTransactions,
            openCategoryDetails,

            // Transfer History
            showTransferHistoryModal,
            transferHistory,
            openTransferHistory,

            // OCR
            handleImageUpload,

            // Toast
            toast,
            hideToast
        };
    }
}).mount('#app');
