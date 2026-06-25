const Service = require('node-windows').Service;
const path = require('path');

// 创建一个新的服务对象
const svc = new Service({
  name: 'FamilyAccounting',
  description: '家庭记账应用 Web 服务',
  script: path.join(__dirname, 'server.js'),
  nodeOptions: [
    '--harmony',
    '--max_old_space_size=4096'
  ]
});

// 监听 "install" 事件，这表示进程已作为服务可用。
svc.on('install', function(){
  console.log('Install complete.');
  svc.start();
});

// 监听 "alreadyinstalled" 事件
svc.on('alreadyinstalled', function(){
  console.log('This service is already installed.');
  svc.start();
});

// 监听 "start" 事件
svc.on('start', function(){
  console.log(svc.name + ' started!\nVisit http://127.0.0.1:3000 to see it in action.');
});

// 安装服务
svc.install();
