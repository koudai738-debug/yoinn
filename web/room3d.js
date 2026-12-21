'use strict';
// 自分の空間の、立体の描き方（WebGL2）。使えない端末では null を返し、galaxy.js が平らな描き方で代わりをする。
// 光のあたり方は、面ごとの絵（明るさの地図）に少しずつ計算して重ねる。部屋を回しても計算し直さないので軽く、止まっているほどなめらかになる。
// 長さの単位は galaxy.js と同じ。x は右、y は下、z は奥（奥の壁が z = L）。
const ROOM_L = 1.5; // 見ている所から奥の壁までの長さ
function createRoom3d() {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const wide = !!gl.getExtension('EXT_color_buffer_float'), touch = matchMedia('(pointer: coarse)').matches, CELL = touch ? 384 : 512, SUN = 4, SKY = 16, // 1回に調べる光の本数。まわりの明るさ（SKY）は粗い地図に何千本も、太陽の影（SUN）は細かい地図に
     MAXB = 14, MAXS = 18, L = ROOM_L;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;\n' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const at = new Map(); return { p, u: name => { if (!at.has(name)) at.set(name, gl.getUniformLocation(p, name)); return at.get(name); } };
  };
  let bake, solid, card;
  try {
    // ---- 明るさの計算：空からの光と、太陽の光。段とプロダクトがさえぎる
    bake = program(`in vec2 q;uniform vec4 rect;uniform vec2 size;out vec2 f;void main(){vec2 p=rect.xy+q*rect.zw;f=q;gl_Position=vec4(p/size*2.-1.,0.,1.);}`, `
in vec2 f;out vec4 o;
uniform vec3 org,e1,e2,nor,sun,cen,rad,room;uniform int kind,nb,ns;uniform vec4 lo[${MAXB}],hi[${MAXB}],foot[${MAXS}],form[${MAXS}];
uniform vec2 right,pad;uniform vec4 way[16];uniform int sky_;uniform float mixing;uniform sampler2D shapes;
// 光がどれだけ届くか。1 はさえぎるものなし
float pass(vec3 a,vec3 d,float soft){
  for(int i=0;i<nb;i++){
    vec3 l=lo[i].xyz,h=hi[i].xyz;float t0,t1;
    float y0=(l.y-a.y)/d.y,y1=(h.y-a.y)/d.y;
    if(lo[i].w>.5){vec2 m=(l.xz+h.xz)*.5,r=(h.xz-l.xz)*.5,p=(a.xz-m)/r,v=d.xz/r;float A=dot(v,v),B=dot(p,v),D=B*B-A*(dot(p,p)-1.);if(D<0.)continue;D=sqrt(D);t0=(-B-D)/A;t1=(-B+D)/A;}
    else{vec2 p=(l.xz-a.xz)/d.xz,v=(h.xz-a.xz)/d.xz,n=min(p,v),x=max(p,v);t0=max(n.x,n.y);t1=min(x.x,x.y);}
    t0=max(t0,min(y0,y1));t1=min(t1,max(y0,y1));
    if(t1>max(t0,0.))return 0.;
  }
  float T=1.;vec3 r=vec3(right.x,0.,right.y),n=vec3(-right.y,0.,right.x);float s=dot(d,n);
  if(abs(s)>1e-5)for(int i=0;i<ns;i++){
    float t=dot(foot[i].xyz-a,n)/s;if(t<=.0005)continue;
    vec3 p=a+d*t-foot[i].xyz;vec2 uv=vec2(dot(p,r)/foot[i].w+.5,1.+p.y/form[i].x);
    if(uv.x<=0.||uv.x>=1.||uv.y<=0.||uv.y>=1.)continue;
    float k=form[i].y;vec2 cell=vec2(mod(k,5.),floor(k/5.));
    T*=1.-textureLod(shapes,(cell+.02+uv*.96)/5.,soft).a*form[i].z;
  }
  return T;
}
void main(){
  vec2 g=(f-pad)/(1.-2.*pad);vec3 n=nor,p;
  if(kind==1){float a=g.x*6.2831853;n=vec3(cos(a),0.,sin(a));p=cen+n*rad+vec3(0.,g.y*e2.y,0.);n=normalize(n/rad);n.y=0.;}
  else p=org+e1*g.x+e2*g.y;
  p.x=clamp(p.x,-room.x+.001,room.x-.001);
  for(int i=0;i<nb;i++){ // 台の下にかくれた所は、いちばん近い外の明るさにそろえる。台の根もとに、ぎざぎざの線を出さない
    vec3 l=lo[i].xyz,h=hi[i].xyz;vec3 q=p+n*.002;if(q.y<l.y||q.y>h.y||q.x<=l.x||q.x>=h.x||q.z<=l.z||q.z>=h.z)continue;
    if(lo[i].w>.5){vec2 m=(l.xz+h.xz)*.5,r=(h.xz-l.xz)*.5,v=(p.xz-m)/r;float g=length(v);if(g<1.)p.xz=m+v/max(g,.001)*r*1.002;}
    else{float a=l.x>-room.x+.01?p.x-l.x:9.,b=h.x<room.x-.01?h.x-p.x:9.,c=p.z-l.z;if(c<=a&&c<=b)p.z=l.z-.001;else if(a<b)p.x=l.x-.001;else p.x=h.x+.001;}
  }
  p+=n*.0018;
  vec3 t=normalize(abs(n.y)>.5?vec3(1.,0.,0.):vec3(0.,1.,0.)),b=cross(n,t);
  float v=0.; // 向きはどの点でも同じ。だから粒が出ない。重ねるほど、なめらかになる
  if(sky_==0){
    float c=dot(n,sun);if(c>0.){vec3 x=normalize(cross(sun,vec3(0.,0.,1.))),y=cross(sun,x);for(int i=0;i<4;i++){float g=way[i].z*6.2831853,q=sqrt(way[i].w)*.06;v+=c*mix(.42,1.,pass(p,normalize(sun+(x*cos(g)+y*sin(g))*q),1.5)); // 影は、ふちをやわらかく、うすめに
    }}
    o=vec4(vec3(v/4.),mixing);return;
  }
  for(int i=0;i<16;i++){
    float a=way[i].x*6.2831853,r=sqrt(way[i].y);vec3 d=normalize(t*cos(a)*r+b*sin(a)*r+n*sqrt(max(1.-r*r,.0001))+vec3(1e-5,2e-5,3e-5));
    float w=9.;if(d.y>0.)w=min(w,(room.y-p.y)/d.y);w=min(w,((d.x>0.?room.x:-room.x)-p.x)/d.x);if(d.z>0.)w=min(w,(${L.toFixed(2)}-p.z)/d.z); // 近くに壁や床があると、すみが少し暗くなる
    v+=mix(.62,mix(.74,1.,smoothstep(0.,.5,w)),pass(p,d,4.5));
  }
  v/=16.;
  if(n.y<-.5)for(int i=0;i<ns;i++)if(form[i].w>0.){ // 足もとの、やわらかい影
    vec3 d=p-foot[i].xyz;if(abs(d.y)>.012)continue;vec2 e=vec2(d.x/(foot[i].w*.5),(d.z-foot[i].w*.1)/(foot[i].w*.3));v*=1.-.28*form[i].w*form[i].z*exp(-dot(e,e)*1.7);
  }
  o=vec4(vec3(v),mixing);
}`);
    const place = `uniform vec4 mx,my,mw;uniform vec4 lens;uniform vec2 size;vec4 put(vec3 p){vec4 v=vec4(p.xy,p.z/${L.toFixed(2)},1.);float w=dot(mw,v);vec2 s=vec2(dot(mx,v),dot(my,v))*lens.z+lens.xy*w;return vec4(s.x/size.x*2.-w,w-s.y/size.y*2.,w*1.02-.0408,w);}`;
    solid = program(place + `in vec3 p,n;in vec3 m;in vec4 e;uniform float sink,base;out vec3 P,N;centroid out vec3 M;out vec4 E;void main(){P=p;if(m.z>.5&&m.z<2.5)P.y=base-(base-p.y)*(1.-sink);N=n;M=m;E=e;gl_Position=put(P);}`, `
in vec3 P,N;centroid in vec3 M;in vec4 E;out vec4 o;uniform sampler2D light,air;uniform vec3 eye,hole,sun;uniform float front,grid,step_;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  if(dot(N,eye-P)<0.||P.z<front)discard;
  if(M.z<.5&&N.z<-.5&&distance(P.xy,hole.xy)<hole.z)discard;
  float v;
  if(M.z>2.5){v=.84+.18*max(dot(normalize(N),sun),0.)+.03*E.x;}
  else{
    if(M.z>1.5&&length(E.xy)>1.)discard;
    v=.905*texture(air,M.xy).r+.205*texture(light,M.xy).r;
  }
  if(grid>0.&&N.y<-.5){vec2 g=P.xz/step_,d=abs(fract(g-.5)-.5)/fwidth(g);v-=grid*.17*(1.-min(min(d.x,d.y),1.));}
  if(M.z>.5&&M.z<1.5&&E.w>0.){float k=min(E.x,min(E.y,E.z)),w=fwidth(k);v+=.045*(1.-smoothstep(w*.4,w*1.6+.0006,k));} // 角が光を受けて、細く明るい
  v=min(v,1.01);v+=(hash(gl_FragCoord.xy)-.5)/255.;
  o=vec4(vec3(v)*vec3(1.,.998,.994),1.);
}`);
    card = program(place + `uniform vec3 at,right;uniform vec2 box;uniform vec4 pose;uniform float grip;out vec2 f;
void main(){vec2 g=vec2(float(gl_VertexID&1),float(gl_VertexID>>1)/16.);f=g; // 写真を横に16段に分けて、かたむけ、しならせ、つぶす。pose：かたむき、しなり、横、縦
  vec2 v=vec2((g.x-.5)*box.x,(1.-g.y)*box.y);v.x+=pose.y*box.y*(1.-g.y)*(1.-g.y);v*=pose.zw;v.y-=grip;float c=cos(pose.x),s=sin(pose.x);v=vec2(v.x*c-v.y*s,v.x*s+v.y*c);v.y+=grip;
  gl_Position=put(at+right*v.x-vec3(0.,v.y,0.));}`, `in vec2 f;out vec4 o;uniform sampler2D pic;uniform float alpha;uniform vec4 flat_;void main(){o=(flat_.a>0.?flat_:texture(pic,f,-.75))*alpha;}`);
  } catch (e) { console.warn('立体の部屋を使えません', e); return null; }

  const unit = gl.createBuffer(), quad = gl.createVertexArray(), mesh = gl.createBuffer(), walls = gl.createVertexArray();
  gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, unit); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  for (const g of [bake]) { const i = gl.getAttribLocation(g.p, 'q'); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 0, 0); }
  gl.bindVertexArray(walls); gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
  [['p', 3, 0], ['n', 3, 12], ['m', 3, 24], ['e', 4, 36]].forEach(([name, n, off]) => { const i = gl.getAttribLocation(solid.p, name); if (i >= 0) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, off); } });
  const texture = (mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const light = texture(), air = texture(), fbo = gl.createFramebuffer(), airFbo = gl.createFramebuffer(), shapes = texture(true), pics = new Map(), sheet_ = document.createElement('canvas'), pen = sheet_.getContext('2d');
  sheet_.width = sheet_.height = CELL * 5; pen.imageSmoothingQuality = 'high';
  let size = 0, faces = [], count = 0, layout = '', geometry = '', lighting = '', shapeKey = '', budget = touch ? 1.1e6 : 4e6, last = 0, slow = 0, heavy = touch;

  // 部屋の面をならべる。area は、明るさの地図の中の場所
  function build({ a, b, blocks, dense }) {
    const list = [], near = -1.1 * L, tall = b * 6.6;
    const add = (o, e1, e2, n, more = {}) => list.push({ o, e1, e2, n, kind: 0, type: 0, w: Math.hypot(...e1), h: Math.hypot(...e2), fine: n[1] < 0 ? 1 : more.type ? .75 : .5, done: 0, sky: 0, seq: 0, turn: 0, ...more });
    const low = -b * 3.6;
    add([-a, b, near], [2 * a, 0, 0], [0, 0, L - near], [0, -1, 0]);
    add([-a, low, L], [2 * a, 0, 0], [0, b - low, 0], [0, 0, -1]);
    add([-a, low, near], [0, 0, L - near], [0, b - low, 0], [1, 0, 0]);
    add([a, low, near], [0, 0, L - near], [0, b - low, 0], [-1, 0, 0]);
    for (const q of blocks) {
      const w = q.r - q.l, d = q.f - q.n, y = b - q.h, m = [(q.l + q.r) / 2, y, (q.n + q.f) / 2], r = [w / 2, 1, d / 2];
      if (w < .002 || d < .002 || q.h < .001) continue;
      add([q.l, y, q.n], [w, 0, 0], [0, 0, d], [0, -1, 0], { type: q.round ? 2 : 1 });
      if (q.round) { list.push({ kind: 1, type: 1, cen: m, rad: r, o: m, e1: [0, 0, 0], e2: [0, q.h, 0], n: [0, 0, 0], fine: .75, done: 0, sky: 0, seq: 0, turn: 0, w: Math.PI * (r[0] + r[2]), h: q.h }); continue; }
      add([q.l, y, q.n], [w, 0, 0], [0, q.h, 0], [0, 0, -1], { type: 1 });
      add([q.l, y, q.n], [0, 0, d], [0, q.h, 0], [-1, 0, 0], { type: 1 });
      add([q.r, y, q.n], [0, 0, d], [0, q.h, 0], [1, 0, 0], { type: 1 });
    }
    for (let k = dense; ; k *= .94) { // 入りきるまで、少しずつ粗くする
      let x = 0, y = 0, row = 0, ok = true;
      for (const f of [...list].sort((p, q) => q.h * q.fine - p.h * p.fine)) { const w = Math.min(size, Math.ceil(f.w * k * f.fine / 8) * 8 + 8), h = Math.min(size, Math.ceil(f.h * k * f.fine / 8) * 8 + 8); if (x + w > size) { x = 0; y += row; row = 0; } if (y + h > size) { ok = false; break; } f.area = [x, y, w, h]; x += w; row = Math.max(row, h); }
      if (ok) break;
    }
    list.forEach((f, i) => { const was = faces[i]; if (was && was.area.join() === f.area.join()) { for (const k of ['done', 'sky', 'seq', 'turn']) f[k] = was[k]; } });
    faces = list;
  }
  function weave({ a, b, hole }) {
    const v = [], put = (p, n, m, type, e) => v.push(...p, ...n, ...m, type, ...e), plus = (o, e1, e2, x, y) => o.map((s, i) => s + e1[i] * x + e2[i] * y);
    for (const f of faces) {
      const [x, y, w, h] = f.area, at = (p, q) => [(x + 2 + p * (w - 4)) / size, (y + 2 + q * (h - 4)) / size];
      if (f.kind) { for (let i = 0; i < 64; i++) for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const g = (i + s) / 64, c = Math.cos(g * 6.2831853), d = Math.sin(g * 6.2831853); put([f.cen[0] + c * f.rad[0], f.cen[1] + t * f.h, f.cen[2] + d * f.rad[2]], [c / f.rad[0], 0, d / f.rad[2]], at(g, t), 1, [t * f.h, 9, 9, 1]); } continue; }
      for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
        const top = f.n[1] < 0, e = f.type === 2 ? [s * 2 - 1, t * 2 - 1, 0, 0] : f.type === 1 ? top ? [t * f.h, 9, 9, 1] : [t * f.h, 9, 9, 1] : [0, 0, 0, 0];
        put(plus(f.o, f.e1, f.e2, s, t), f.n, at(s, t), f.type, e);
      }
    }
    for (let i = 0; i < 72; i++) for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const g = (i + s) / 72 * 6.2831853, x = Math.cos(g), y = Math.sin(g); put([hole[0] + x * hole[2], hole[1] + y * hole[2], L + t * .075], [-x, -y, 0], [0, 0], 3, [t, 0, 0, 0]); } // 丸窓の、壁の厚み
    count = v.length / 13; gl.bindBuffer(gl.ARRAY_BUFFER, mesh); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
  }
  function relight(s, first, moving) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, size, size); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(bake.p); gl.bindVertexArray(quad); const u = bake.u;
    const flat = Math.hypot(s.sun[0], s.sun[2]) || 1, right = [-s.sun[2] / flat, s.sun[0] / flat].map((v, i, r) => r[0] < 0 ? -v : v), boxes = s.blocks.slice(0, MAXB), things = s.cards.slice(0, MAXS);
    gl.uniform2f(u('size'), size, size); gl.uniform3f(u('sun'), ...s.sun); gl.uniform3f(u('room'), s.a, s.b, 0); gl.uniform2f(u('right'), ...right);
    gl.uniform1i(u('nb'), boxes.length); gl.uniform1i(u('ns'), things.length); gl.uniform1i(u('shapes'), 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shapes);
    if (boxes.length) { gl.uniform4fv(u('lo'), boxes.flatMap(q => [q.l, s.b - q.h, q.n, q.round ? 1 : 0])); gl.uniform4fv(u('hi'), boxes.flatMap(q => [q.r, s.b + .01, q.f + (q.f > L - .002 ? .02 : 0), 0])); }
    if (things.length) { gl.uniform4fv(u('foot'), things.flatMap(q => [q.x, q.y, q.z, q.w])); gl.uniform4fv(u('form'), things.flatMap((q, i) => [q.h, i, q.alpha, q.stand ? 1 : 0])); }
    const aim = sky => { gl.bindFramebuffer(gl.FRAMEBUFFER, sky ? airFbo : fbo); gl.viewport(0, 0, sky ? size / 4 : size, sky ? size / 4 : size); gl.uniform1i(u('sky_'), sky ? 1 : 0); };
    const bakeOne = (f, sky) => {
      const [x, y, w, h] = f.area, share = 1 / ((sky ? f.sky : f.done) + 1), dirs = new Float32Array(64), rays = sky ? SKY : SUN, from = (sky ? f.turn : f.seq) * rays;
      for (let i = 0; i < rays; i++) { const g = from + i + 1; dirs.set([(.5 + g * .7548776662466927) % 1, (.5 + g * .5698402909980532) % 1, (.25 + g * .6180339887498949) % 1, (.5 + g * .4142135623730950) % 1], i * 4); }
      if (sky) { f.sky++; f.turn = (f.turn + 1) % 4096; } else { f.done++; f.seq = (f.seq + 1) % 4096; }
      if (share === 1) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
      gl.uniform1f(u('mixing'), share); gl.uniform4fv(u('way'), dirs);
      gl.uniform4f(u('rect'), x, y, w, h); gl.uniform2f(u('pad'), 2 / w, 2 / h); gl.uniform1i(u('kind'), f.kind);
      gl.uniform3f(u('org'), ...f.o); gl.uniform3f(u('e1'), ...f.e1); gl.uniform3f(u('e2'), ...f.e2); gl.uniform3f(u('nor'), ...f.n); if (f.kind) { gl.uniform3f(u('cen'), ...f.cen); gl.uniform3f(u('rad'), ...f.rad); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return w * h * rays / (sky ? 64 : 4);
    };
    const now = performance.now(), gap = now - last; last = now;
    if (moving && gap < 200) { slow += ((gap > 20) - slow) * .2; if (slow > .5) { heavy = true; slow = 0; } }
    if (first || moving) for (const sky of [true, false]) { // 動いている間は、少し前までの光と混ぜる。影が、やわらかくついてくる
      aim(sky); const k = sky ? 'sky' : 'done', most = sky ? 5 : 7;
      for (const f of faces) { f[k] = first ? 0 : Math.min(f[k], most); for (let i = first ? sky ? 16 : 6 : heavy ? 1 : 2; i; i--) { bakeOne(f, sky); if (!first) f[k] = Math.min(f[k], most); } }
    } else { // 止まったら、遅れている面から順に重ねていく。重い端末では、1回の量を減らす
      if (gap < 200) { slow += ((gap > 26) - slow) * .15; if (slow > .5) { budget = Math.max(3e5, budget * .7); slow = 0; } }
      for (const sky of [true, false]) { aim(sky); const k = sky ? 'sky' : 'done', most = sky ? ENOUGH_ * 2 : ENOUGH_; let left = budget / 2; while (left > 0) { const f = faces.reduce((a, b) => b[k] < a[k] ? b : a); if (f[k] >= most) break; left -= bakeOne(f, sky); } }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const ENOUGH_ = 80, settled = () => faces.every(f => f.done >= ENOUGH_ && f.sky >= ENOUGH_ * 2); // これだけ重ねたら、計算をやめる
  // s：a, b（部屋の半分の幅と高さ）, blocks, hole（丸窓）, cards（プロダクト）, sun（太陽の向き）, m（部屋の位置を画面に移す式）, k, cx, cy, W, H, ratio, face（こちらを向く横向き）, sink, front, grid
  function draw(s) {
    const pw = Math.floor(s.W * s.ratio), ph = Math.floor(s.H * s.ratio); if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    const want = Math.min(touch ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)); if (size !== want) { size = want; layout = geometry = ''; for (const [t, b, n] of [[light, fbo, size], [air, airFbo, size / 4]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, wide ? gl.R16F : gl.RGBA8, n, n, 0, wide ? gl.RED : gl.RGBA, wide ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    const r = v => Math.round(v * 2000), form = [r(s.a), s.blocks.map(q => [r(q.r - q.l), r(q.f - q.n), r(q.h), q.round ? 1 : 0])].join(), place_ = form + s.blocks.map(q => [r(q.l), r(q.n)]) + s.hole.map(r);
    const shape = s.cards.map(q => q.id + q.canvas.width).join(), glow = place_ + s.sun.map(r) + s.cards.map(q => [r(q.x), r(q.y), r(q.z), r(q.w), Math.round(q.alpha * 12)]);
    if (s.bake !== false) {
      const first = form !== layout; if (first) layout = form;
      if (place_ !== geometry) { geometry = place_; build({ ...s, dense: touch ? 900 : 1500 }); weave(s); }
      if (shape !== shapeKey) { // プロダクトの輪郭。影の形に使う
        shapeKey = shape; pen.clearRect(0, 0, CELL * 5, CELL * 5); s.cards.slice(0, MAXS).forEach((q, i) => pen.drawImage(q.canvas, (i % 5 + .02) * CELL, (Math.floor(i / 5) + .02) * CELL, CELL * .96, CELL * .96));
        gl.bindTexture(gl.TEXTURE_2D, shapes); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet_); gl.generateMipmap(gl.TEXTURE_2D); lighting = '';
      }
      const moving = glow !== lighting; lighting = glow;
      if (first || moving || !settled()) relight(s, first, moving);
    }
    gl.viewport(0, 0, pw, ph); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    const lens = g => { gl.useProgram(g.p); gl.uniform4f(g.u('mx'), ...s.m[0]); gl.uniform4f(g.u('my'), ...s.m[1]); gl.uniform4f(g.u('mw'), ...s.m[2]); gl.uniform4f(g.u('lens'), s.cx, s.cy, s.k, 0); gl.uniform2f(g.u('size'), s.W, s.H); };
    if (!count) return false;
    lens(solid); gl.bindVertexArray(walls); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, light); gl.uniform1i(solid.u('light'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, air); gl.uniform1i(solid.u('air'), 1); gl.activeTexture(gl.TEXTURE0);
    gl.uniform3f(solid.u('eye'), ...s.eye); gl.uniform3f(solid.u('hole'), ...s.hole); gl.uniform3f(solid.u('sun'), ...s.sun); gl.uniform1f(solid.u('front'), s.front ?? -9); gl.uniform1f(solid.u('sink'), s.sink || 0); gl.uniform1f(solid.u('base'), s.b); gl.uniform1f(solid.u('grid'), s.grid || 0); gl.uniform1f(solid.u('step_'), .075);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    if (!s.plain && s.cards.length) {
      lens(card); gl.bindVertexArray(quad); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1i(card.u('pic'), 0);
      const far = q => s.m[2][0] * q.x + s.m[2][1] * q.y + s.m[2][2] * q.z / L;
      for (const q of [...s.cards].sort((p, t) => far(t) - far(p))) {
        let pic = pics.get(q.id); if (!pic || pic.from !== q.canvas) { if (pic) gl.deleteTexture(pic.t); pic = { t: texture(true), from: q.canvas }; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q.canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); pics.set(q.id, pic); }
        gl.uniform3f(card.u('right'), ...(q.wall ? [1, 0, 0] : [s.face[0], 0, s.face[1]])); // 壁の物は、壁に沿ったまま
        gl.uniform1f(card.u('alpha'), q.alpha);
        const { tilt = 0, bend = 0, wide = 1, tall = 1, big = 1, grip = 0 } = q.pose || {}, h = q.h * big;
        if (q.cord) { gl.uniform4f(card.u('pose'), tilt, 0, 1, 1); gl.uniform1f(card.u('grip'), grip - h * .985); gl.uniform3f(card.u('at'), q.x, q.y - h * .985, q.z); gl.uniform2f(card.u('box'), .0015, s.b * 4); gl.uniform4f(card.u('flat_'), .19, .185, .175, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 34); }
        gl.bindTexture(gl.TEXTURE_2D, pic.t); gl.uniform4f(card.u('flat_'), 0, 0, 0, 0); gl.uniform4f(card.u('pose'), tilt, bend, wide, tall); gl.uniform1f(card.u('grip'), grip); gl.uniform3f(card.u('at'), q.x, q.y, q.z); gl.uniform2f(card.u('box'), q.w * big, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 34);
      }
      gl.depthMask(true);
    }
    return s.bake !== false && !settled();
  }
  let lost = false; c.addEventListener('webglcontextlost', () => { lost = true; });
  return { canvas: c, draw, get ok() { return !lost; } };
}
