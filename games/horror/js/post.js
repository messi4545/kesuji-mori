// K-CITY INCIDENT REMAKE - ポストプロセス（HDR → ブルーム → 色調 → フィルム）

class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.quality = 'high';
    this.params = {
      tint: new THREE.Color(1, 1, 1), lift: new THREE.Color(0, 0, 0),
      exposure: 1.0, bloom: 0.55, vignette: 1.0, grain: 0.05, aberration: 0.0,
      damage: 0, danger: 0, focus: 0, fade: 0, saturation: 1
    };
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(geo, null);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
    const mk = (uniforms, fs) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: 'varying vec2 vUv;\n' + fs, depthTest: false, depthWrite: false });

    this.down = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `
      uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 s(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(24.));
        if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,1.7,l); } return c; }
      void main(){ vec3 c=s(vec2(0.))*.25;
        c+=(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125;
        c+=(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.0625;
        gl_FragColor=vec4(c,1.); }`);
    this.up = mk({ t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform sampler2D b; uniform vec2 px;
      void main(){ vec3 c=texture2D(t,vUv).rgb*.25;
        c+=(texture2D(t,vUv+vec2(-1.,-1.)*px).rgb+texture2D(t,vUv+vec2(1.,-1.)*px).rgb+texture2D(t,vUv+vec2(-1.,1.)*px).rgb+texture2D(t,vUv+vec2(1.,1.)*px).rgb)*.1875;
        gl_FragColor=vec4(c+texture2D(b,vUv).rgb,1.); }`);
    this.final = mk({
      t: { value: null }, b: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2() },
      tint: { value: this.params.tint }, lift: { value: this.params.lift },
      exposure: { value: 1 }, bloom: { value: 0.5 }, vig: { value: 1 }, grain: { value: 0.05 }, ab: { value: 0 },
      damage: { value: 0 }, danger: { value: 0 }, focus: { value: 0 }, fade: { value: 0 }, sat: { value: 1 }
    }, `
      uniform sampler2D t; uniform sampler2D b; uniform float time,exposure,bloom,vig,grain,ab,damage,danger,focus,fade,sat;
      uniform vec3 tint,lift; uniform vec2 res;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){
        vec2 q=vUv-.5; float r2=dot(q,q);
        vec2 off=q*r2*(.006+ab*.05);
        vec3 c=vec3(texture2D(t,vUv+off).r,texture2D(t,vUv).g,texture2D(t,vUv-off).b);
        c+=texture2D(b,vUv).rgb*bloom;
        c=c*exposure*tint+lift;
        c=aces(c);
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(l),c,sat*(1.-danger*.65)*(1.-focus*.55));
        c=mix(c,c*vec3(.75,.95,1.2),focus*.6);
        float v=1.-smoothstep(.10,.72,r2*(1.+vig*.6+focus*.8))*.88*vig;
        c*=v;
        float edge=smoothstep(.08,.5,r2);
        c=mix(c,vec3(.42,.0,.0),edge*clamp(damage*.9+danger*.28*(.7+.3*sin(time*5.)),0.,.9));
        c=pow(max(c,0.),vec3(1./2.2));
        c+=(h(vUv*res+fract(time)*61.)-.5)*grain*(1.2-l);
        gl_FragColor=vec4(c*(1.-fade),1.);
      }`);
    this.mips = [];
    this.setSize();
  }

  setQuality(q) { this.quality = q; this.setSize(); }

  setSize() {
    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    const w = Math.max(2, size.x), h = Math.max(2, size.y);
    if (this.rt) this.rt.dispose();
    this.mips.forEach(m => m.forEach(x => x && x.dispose()));
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const gl2 = this.renderer.capabilities.isWebGL2;
    if (gl2) this.renderer.getContext().getExtension('EXT_color_buffer_float');
    if (gl2 && this.quality !== 'low') {
      this.rt = new THREE.WebGLMultisampleRenderTarget(w, h, opt);
      this.rt.samples = this.quality === 'high' ? 4 : 2;
    } else {
      this.rt = new THREE.WebGLRenderTarget(w, h, opt);
    }
    const levels = this.quality === 'low' ? 3 : 5;
    this.mips = [];
    for (let i = 1; i <= levels; i++) {
      const mw = Math.max(2, w >> i), mh = Math.max(2, h >> i);
      this.mips.push([new THREE.WebGLRenderTarget(mw, mh, Object.assign({ depthBuffer: false }, opt)), i < levels ? new THREE.WebGLRenderTarget(mw, mh, Object.assign({ depthBuffer: false }, opt)) : null]);
    }
    this.final.uniforms.res.value.set(w, h);
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  render(scene, camera, time) {
    const r = this.renderer, p = this.params;
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    const shadowAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;

    let src = this.rt;
    this.mips.forEach((m, i) => {
      this.down.uniforms.t.value = src.texture;
      this.down.uniforms.px.value.set(1 / src.width, 1 / src.height);
      this.down.uniforms.first.value = i === 0 ? 1 : 0;
      this.pass(this.down, m[0]);
      src = m[0];
    });
    for (let i = this.mips.length - 2; i >= 0; i--) {
      this.up.uniforms.t.value = src.texture;
      this.up.uniforms.b.value = this.mips[i][0].texture;
      this.up.uniforms.px.value.set(1 / src.width, 1 / src.height);
      this.pass(this.up, this.mips[i][1]);
      src = this.mips[i][1];
    }
    const u = this.final.uniforms;
    u.t.value = this.rt.texture; u.b.value = src.texture; u.time.value = time % 1000;
    u.exposure.value = p.exposure; u.bloom.value = p.bloom / this.mips.length * 1.6; u.vig.value = p.vignette;
    u.grain.value = p.grain; u.ab.value = p.aberration; u.damage.value = p.damage; u.danger.value = p.danger;
    u.focus.value = p.focus; u.fade.value = p.fade; u.sat.value = p.saturation;
    this.pass(this.final, null);
    r.shadowMap.autoUpdate = shadowAuto;
  }

  // 部屋ごとの色調
  grade({ tint = [1, 1, 1], lift = [0, 0, 0], exposure = 1, saturation = 1 } = {}) {
    this.params.tint.setRGB(...tint);
    this.params.lift.setRGB(...lift);
    this.params.exposure = exposure;
    this.params.saturation = saturation;
  }
}
window.PostFX = PostFX;
