/* Shared local demo contract. Not an authentication or tenant-security boundary. */
window.HavenPlatform=(()=>{
 const KEY='haven-platform-v1', legacy='morgan', read=(k,f=null)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}}, write=(k,v)=>localStorage.setItem(k,JSON.stringify(v)), id=(p='id')=>p+'-'+crypto.randomUUID(), stamp=()=>new Date().toISOString(), keys=t=>({data:'haven-crm-v1'+(t===legacy?'':':'+t),auth:'haven-crm-auth-v2'+(t===legacy?'':':'+t),session:'haven-crm-session-v2'+(t===legacy?'':':'+t)});
 const hash=async(p,s)=>{let enc=new TextEncoder(),k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);return [...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(s),iterations:100000,hash:'SHA-256'},k,256))].map(x=>x.toString(16).padStart(2,'0')).join('')};
 const credential=async p=>{let salt=crypto.randomUUID();return {salt,hash:await hash(p,salt),revision:id('auth')}};
 const get=()=>read(KEY); const tenant=t=>get()?.tenants.find(x=>x.id===t); const data=t=>read(keys(t).data); const planCode=p=>({Standard:'Starter',Premium:'Professional',Team:'Team'})[p]||'Starter'; const planName=p=>({Starter:'Standard',Professional:'Premium',Team:'Team',Standard:'Standard',Premium:'Premium'})[p]||'Premium';
 const permitted=t=>!t||t.status==='Actif'||t.status==='Essai'; const entitlement=t=>!t||(['Actif','Essai','Impayé'].includes(t.subscription));
 const active=t=>permitted(t)&&entitlement(t); const audit=(db,actor,action,target)=>{db.audit.unshift({id:id('log'),date:stamp(),actor,action,target});db.audit=db.audit.slice(0,1000)};
 const current=()=>{let q=new URLSearchParams(location.search).get('tenant'); if(q&&/^[a-z0-9-]+$/.test(q))sessionStorage.setItem('haven-active-tenant',q);return sessionStorage.getItem('haven-active-tenant')||legacy};
 const otherSites=t=>(get()?.tenants||[]).filter(x=>x.id!==t).map(x=>({tenant:x,site:data(x.id)?.website||{slug:x.slug,domains:[]}}));
 return {KEY,legacy,read,write,id,stamp,keys,hash,credential,get,tenant,data,planCode,planName,active,audit,current,otherSites};
})();
