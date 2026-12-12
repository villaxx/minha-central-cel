// so recebe os avisos do PC; nao guarda paginas
self.addEventListener('push',ev=>{
  let d={titulo:'Minha Central',corpo:''};try{d=ev.data.json()}catch(e){}
  ev.waitUntil(self.registration.showNotification(d.titulo,{body:d.corpo,icon:'icone-pc.png'}));
});
self.addEventListener('notificationclick',ev=>{ev.notification.close();ev.waitUntil(clients.openWindow('./'))});
