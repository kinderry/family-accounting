const Service = require('node-windows').Service;
const path = require('path');

// 创建一个新的服务对象
const svc = new Service({
  name: 'FamilyAccounting',
  script: path.join(__dirname, 'server.js')
});

// 监听 "uninstall" 事件
svc.on('uninstall', function(){
  console.log('Uninstall complete.');
  console.log('The service exists: ', svc.exists);
});

// 卸载服务
svc.uninstall();
