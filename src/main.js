import * as THREE from 'three';

const app=document.getElementById('app');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x77b3c8); scene.fog=new THREE.FogExp2(0x8ebaca,.006);
const camera=new THREE.PerspectiveCamera(52,innerWidth/innerHeight,.1,900);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
app.appendChild(renderer.domElement);

const hemi=new THREE.HemisphereLight(0xbfe2ff,0x6a6045,2.1);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffe7c2,4.2);sun.position.set(-90,140,40);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-120;sun.shadow.camera.right=120;sun.shadow.camera.top=120;sun.shadow.camera.bottom=-120;sun.shadow.camera.far=350;scene.add(sun);

const mat=(c,r=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r});
const box=(w,h,d,material,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;scene.add(m);return m};

// ocean and beachfront
const ocean=new THREE.Mesh(new THREE.PlaneGeometry(700,700),new THREE.MeshStandardMaterial({color:0x1d91ad,roughness:.25,metalness:.15}));ocean.rotation.x=-Math.PI/2;ocean.position.set(0,-.12,-205);scene.add(ocean);
box(700,.3,60,mat(0xd1bd9b),0,.05,-145); // beach
box(700,.08,36,mat(0x72c7a4),0,.12,-125); // grass strip

// roads and blocks
const roadMat=mat(0x292d31,.9), sidewalk=mat(0xb8aa96,.95);
for(let i=-180;i<=180;i+=45){box(12,.12,400,roadMat,i,.03,0);box(12,.08,400,mat(0xd1d0b2),i,.11,0); // lane separators later
}
for(let z=-180;z<=180;z+=45){box(400,.12,12,roadMat,0,.04,z);}
for(let x=-180;x<=180;x+=45)for(let z=-180;z<=180;z+=45){
  if(x>-150&&x<150){box(32,.11,32,sidewalk,x,z,.11);}
}

// road markings
for(let i=-180;i<=180;i+=10){for(let r=-1;r<=1;r+=45){box(.18,.02,5,mat(0xf0dda0),r+i,.15,0)}}

// skyline and district buildings
const buildings=[];
const colors=[0x5db5ba,0xe9a8a1,0xf1c978,0xded8ca,0x76a8b8,0xc98d85];
for(let bx=-135;bx<=135;bx+=45)for(let bz=-135;bz<=135;bz+=45){
  if(Math.abs(bx)<25&&Math.abs(bz)<25)continue;
  if(Math.abs(bz)>120&&Math.abs(bx)<20)continue;
  const seed=Math.abs(bx*31+bz*17)%colors.length;const w=24+((seed*7)%7);const d=24+((seed*5)%8);const h=18+(Math.abs(bx+bz*2)%58);
  const b=box(w,h,d,mat(colors[seed],.72),bx,bz,h/2+.15);
  buildings.push(b);
  // roof
  box(w*.7,1.4,d*.7,mat(0xddd2bd),bx,bz,h+.7);
  // windows bands
  for(let y=5;y<h-3;y+=5){box(w+.12,.25,d+.12,mat(0x9bd0dc,.25),bx,bz,y)}
}

// downtown towers
for(const [x,z,h,c] of [[-25,-25,82,0xe9d4b2],[25,-25,68,0x7eb4c3],[25,25,92,0xd89f91],[-25,25,72,0xb4b6bc]]){
 const b=box(28,h,28,mat(c,.55),x,z,h/2+.1);buildings.push(b);
 for(let y=8;y<h;y+=7)box(28.2,2.2,28.2,mat(0x5a8fa0,.25),x,z,y);
 box(7,8,7,mat(c),x,z,h+4);box(2,14,2,mat(0x45484c),x,z,h+12)
}

// palms
function palm(x,z,s=1){
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35*s,.55*s,7*s,8),mat(0x77604b));trunk.position.set(x,3.5*s,z);trunk.castShadow=true;scene.add(trunk);
 const crown=new THREE.Group();crown.position.set(x,7.2*s,z);
 for(let i=0;i<8;i++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.7*s,5*s,5),mat(0x276e49));leaf.position.set(Math.cos(i*Math.PI/4)*1.7*s,0,Math.sin(i*Math.PI/4)*1.7*s);leaf.rotation.z=Math.PI/2.8;leaf.rotation.y=-i*Math.PI/4;leaf.castShadow=true;crown.add(leaf)}
 scene.add(crown);
}
for(let z=-175;z<-115;z+=12)palm(-128+(z%24),z,.85);for(let z=-175;z<-115;z+=12)palm(128+(z%24),z,.85);
for(let x=-160;x<160;x+=25)palm(x,-112+(Math.abs(x)%20)*.15,.75);

// vehicles
const cars=[];
function car(x,z,color,rot=0){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(3.7,.8,7.2),mat(color,.35));body.position.y=1;body.castShadow=true;g.add(body);const top=new THREE.Mesh(new THREE.BoxGeometry(3.2,.9,3.8),mat(0x26394a,.2));top.position.y=1.75;top.position.z=-.3;top.castShadow=true;g.add(top);for(const sx of [-1.9,1.9])for(const sz of [-2.2,2.2]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.62,.62,.42,12),mat(0x17191b));w.rotation.z=Math.PI/2;w.position.set(sx,.65,sz);g.add(w)}g.position.set(x,0,z);g.rotation.y=rot;scene.add(g);cars.push(g);return g}
car(-51,-20,0xc92838,Math.PI/2);car(51,-65,0xf3d98a,-Math.PI/2);car(-96,26,0x305d86,Math.PI/2);car(142,-68,0xf3f0df,-Math.PI/2);car(20,138,0x20242c,0);

// robbery targets: shop and bank
function target(name,x,z,c){const g=new THREE.Group();g.position.set(x,0,z);
 const building=box(16,10,14,mat(c),x,z,5);building.userData.target=name;
 const sign=new THREE.Mesh(new THREE.BoxGeometry(12,.9,.25),mat(name==='BANK'?0xe6c765:0xf65e59));sign.position.set(x,7.2,z-7.1);g.add(sign);
 const door=box(3.4,5.4,.25,mat(0x17394a),x,z-7.15,2.7);
 const target={name,x,z,done:false,marker:null};targets.push(target);return target}
const targets=[];
target('SHOP',-67,-67,0xf07e70);target('BANK',67,67,0xbebdb4);

// character Jason-inspired original low-poly male
const player=new THREE.Group();
const skin=mat(0x9a6948);const shirt=mat(0xf1eee0);const pants=mat(0x263d55);const hair=mat(0x211715);
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.75,1.8,4,8),shirt);torso.position.y=2.35;torso.castShadow=true;player.add(torso);
const head=new THREE.Mesh(new THREE.SphereGeometry(.55,16,12),skin);head.position.y=4.15;head.castShadow=true;player.add(head);
const cap=new THREE.Mesh(new THREE.CylinderGeometry(.58,.58,.25,12),hair);cap.position.y=4.55;player.add(cap);
for(const sx of [-1.15,1.15]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.22,1.3,4,8),shirt);arm.position.set(sx,2.45,0);arm.castShadow=true;player.add(arm)}
for(const sx of [-.45,.45]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.32,1.7,4,8),pants);leg.position.set(sx,.95,0);leg.castShadow=true;player.add(leg)}
player.position.set(0,0,110);scene.add(player);

// clouds
for(let i=0;i<16;i++){const c=new THREE.Mesh(new THREE.SphereGeometry(7+(i%4)*2,10,7),mat(0xffffff,.9));c.scale.y=.25;c.position.set(-300+i*42,70+(i%3)*8,-100-(i%5)*18);scene.add(c)}

let yaw=0,pitch=.18,keys={},cash=1250,wanted=0,near=null;
const keysDown=new Set();
addEventListener('keydown',e=>{keys[e.code]=true;keysDown.add(e.code);if(e.code==='KeyE')action()});
addEventListener('keyup',e=>{keys[e.code]=false;keysDown.delete(e.code)});
let dragging=false,lastX=0,lastY=0;
renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;lastY=e.clientY});addEventListener('pointerup',()=>dragging=false);addEventListener('pointermove',e=>{if(dragging){yaw-= (e.clientX-lastX)*.004;pitch=Math.max(.05,Math.min(.7,pitch+(e.clientY-lastY)*.003));lastX=e.clientX;lastY=e.clientY}});

// touch joystick
let joyX=0,joyY=0;const joy=document.getElementById('joy'),stick=document.getElementById('stick');
function joyMove(e){const r=joy.getBoundingRect(),p=e.touches?e.touches[0]:e,x=p.clientX-(r.left+r.width/2),y=p.clientY-(r.top+r.height/2);const m=Math.max(38,Math.hypot(x,y));joyX=x/m;joyY=y/m;stick.style.transform=`translate(${joyX*25}px,${joyY*25}px)`}
joy?.addEventListener('pointerdown',e=>{joy.setPointerCapture(e.pointerId);joyMove(e)});joy?.addEventListener('pointermove',e=>{if(e.buttons)joyMove(e)});joy?.addEventListener('pointerup',()=>{joyX=joyY=0;stick.style.transform=''});document.getElementById('action')?.addEventListener('pointerdown',action);

function action(){if(!near)return;if(near.done)return;near.done=true;wanted=Math.min(3,wanted+1);cash+=near.name==='BANK'?8500:950;
document.getElementById('cash').textContent='$'+cash.toLocaleString('en-US');document.getElementById('missionText').textContent=near.name==='BANK'?'Сейф открыт — покиньте район!':'Магазин ограблен — ищите другую точку';updateWanted();near.done=true}
function updateWanted(){document.querySelectorAll('.wanted i').forEach((el,i)=>el.classList.toggle('on',i<wanted))}

const clock=new THREE.Clock();let walk=0;
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);
 let fx=0,fz=0;if(keys.KeyW||keys.ArrowUp)fz-=1;if(keys.KeyS||keys.ArrowDown)fz+=1;if(keys.KeyA||keys.ArrowLeft)fx-=1;if(keys.KeyD||keys.ArrowRight)fx+=1;fx+=joyX*.9;fz+=joyY*.9;
 if(fx||fz){const len=Math.hypot(fx,fz);fx/=len;fz/=len;const speed=(keys.ShiftLeft||keys.ShiftRight)?11:6.2;const sin=Math.sin(yaw),cos=Math.cos(yaw);const dx=(fx*cos-fz*sin)*speed*dt,dz=(fx*sin+fz*cos)*speed*dt;player.position.x=Math.max(-175,Math.min(175,player.position.x+dx));player.position.z=Math.max(-175,Math.min(175,player.position.z+dz));player.rotation.y=Math.atan2(dx,dz);walk+=dt*speed;player.children.forEach((c,i)=>{if(i>=4)c.rotation.x=Math.sin(walk)*.25})}
 const dist=10.5,cx=Math.sin(yaw)*dist,cz=Math.cos(yaw)*dist;
 const desired=new THREE.Vector3(player.position.x-cx,player.position.y+6+pitch*8,player.position.z-cz);
 camera.position.lerp(desired,1-Math.pow(.001,dt));camera.lookAt(player.position.x,2.8,player.position.z);
 near=null;let nd=999;for(const t of targets){if(t.done)continue;const d=player.position.distanceTo(new THREE.Vector3(t.x,0,t.z));if(d<12&&d<nd){near=t;nd=d}}
 const prompt=document.getElementById('prompt');if(near&&!near.done){prompt.classList.add('show');document.getElementById('promptText').textContent=near.name==='BANK'?'ВЗЛОМАТЬ БАНК':'ОГРАБИТЬ МАГАЗИН'}else prompt.classList.remove('show');
 renderer.render(scene,camera)}
animate();
updateWanted();setTimeout(()=>document.getElementById('loading').classList.add('done'),700);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
