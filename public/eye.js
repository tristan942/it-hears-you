// The creature's eye: veins, iris and pupil are drawn by the shader, so they stay sharp when it fills the window.
import * as THREE from 'three';
// Nothing outside may show inside the hull: a tube of radius 1.43 around (0, 1.2), from the front wall to the back.
export const HULL = { value: 1 }, hullTest = p => `if(uHull>.5 && ${p}.z>-1.74 && ${p}.z<1.6 && length(${p}.xy-vec2(0.,1.2))<1.43) discard;`;
export function makeEye(radius) {
  const uniforms = { uPupil: { value: .4 }, uTime: { value: 0 }, uGlow: { value: 0 }, uLamp: { value: new THREE.Vector3() }, uLamp2: { value: new THREE.Vector3() }, uCabin: { value: new THREE.Vector3() }, uLampPower: { value: 1 }, uFog: { value: .11 }, uHull: HULL };
  const mat = new THREE.ShaderMaterial({ uniforms,
    vertexShader: `varying vec3 vD, vW, vN, vLV; void main(){ vD = normalize(position); float a = acos(clamp(vD.z,-1.,1.)); vec3 p = position*(1.+.055*smoothstep(.72,.1,a));
      vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*vD); vLV = transpose(mat3(modelMatrix))*(cameraPosition-w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vD, vW, vN, vLV; uniform float uPupil,uTime,uGlow,uLampPower,uFog,uHull; uniform vec3 uLamp,uLamp2,uCabin;
      float h(vec3 p){ p = fract(p*.3183+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      float vein(vec3 p){ vec3 q=p+.55*vec3(fb(p*1.7),fb(p*1.7+9.),fb(p*1.7+17.)); return pow(1.-abs(2.*fb(q*1.6)-1.),13.); }
      float spec(vec3 N, vec3 V, vec3 L, float p){ return pow(max(dot(N,normalize(L+V)),0.),p); }
      void main(){ ${hullTest('vW')}
        vec3 D=normalize(vD), N=normalize(vN), V=normalize(cameraPosition-vW), lv=normalize(vLV);
        const float R=.62; float a=acos(clamp(D.z,-1.,1.));
        vec3 I=normalize(D-(lv-D*dot(lv,D))*.13*smoothstep(R,0.,a));                       // the iris sits behind the cornea
        float r=acos(clamp(I.z,-1.,1.))/R, ph=atan(I.y,I.x); vec3 c=vec3(cos(ph),sin(ph),0.);
        // white of the eye: old ivory, yellow stains, burst vessels
        float far=smoothstep(.6,1.25,a); vec3 sc=mix(vec3(.50,.44,.31),vec3(.34,.22,.10),fb(D*3.+3.)*.9); 
        float v1=vein(D*2.1), v2=vein(D*4.7+5.); sc=mix(sc,vec3(.20,.008,.006),clamp(v1*1.2*(.35+far)+v2*.75*(.2+far),0.,.93));
        sc=mix(sc,vec3(.26,.02,.015),smoothstep(.52,.75,fb(D*2.3+20.))*.75*far); sc*=mix(1.,.45,smoothstep(1.1,1.5,a));
        // iris
        float fib=fb(vec3(c.xy*9.,r*2.2)), fine=fb(vec3(c.xy*34.,r*3.5+4.)), crypt=smoothstep(.42,.3,fb(vec3(c.xy*5.,r*6.+11.)));
        vec3 ir=mix(vec3(.30,.33,.16),vec3(.52,.50,.30),fib); ir=mix(ir,vec3(.45,.15,.02),smoothstep(.75,.28,r)); ir*=.35+1.35*fine; ir*=1.-.65*crypt;
        ir=mix(ir,vec3(.62,.60,.50),.22*smoothstep(.35,.7,fb(D*4.+uTime*.01)));              // cataract haze
        ir*=1.-.9*smoothstep(.8,1.02,r);
        vec3 col=mix(ir,sc,smoothstep(.95,1.06,r+.04*(fib-.5)));
        // torn pupil: a slit when it hunts, a hole when it finds you
        vec2 pq=vec2(I.x/mix(.42,1.,uPupil),I.y); float pr=length(pq)/sin(R)+.05*(n(vec3(c.xy*7.,1.))-.5)+.02*(n(vec3(c.xy*23.,2.))-.5);
        float ps=mix(.34,.74,uPupil), pu=smoothstep(ps+.018,ps-.018,pr); col=mix(col,vec3(0.),pu);
        col=mix(col,vec3(.25,.07,.01),.5*smoothstep(.07,0.,abs(pr-ps-.03))*(1.-pu));
        // light
        vec3 L1=uLamp-vW, L2=uLamp2-vW, L3=uCabin-vW; float d1=dot(L1,L1), d2=dot(L2,L2), d3=dot(L3,L3); L1=normalize(L1); L2=normalize(L2); L3=normalize(L3);
        float w1=pow(clamp(dot(N,L1)*.6+.4,0.,1.),1.5), w2=pow(clamp(dot(N,L2)*.6+.4,0.,1.),1.5), w3=clamp(dot(N,L3)*.6+.4,0.,1.);
        vec3 lc=vec3(.75,.95,1.)*uLampPower, cc=vec3(1.,.62,.36); float e1=3.2/(d1+1.2), e2=3.2/(d2+1.2), e3=.8/(d3+.5);
        vec3 o=col*(lc*(w1*e1+w2*e2)+cc*w3*e3*1.6+.012);
        o+=(1.-pu)*vec3(.28,.03,.01)*.25*(pow(clamp(1.-dot(N,V),0.,1.),2.))*(e1+e2+e3);             // light bleeding through wet flesh
        vec3 b=vec3(n(D*38.),n(D*38.+5.),n(D*38.+9.))-.5; vec3 W=normalize(N+b*.035);
        o+=lc*(spec(W,V,L1,900.)*9.*e1+spec(W,V,L2,900.)*9.*e2)+lc*(spec(W,V,L1,60.)*e1+spec(W,V,L2,60.)*e2)*.22+cc*(spec(W,V,L3,500.)*4.+spec(W,V,L3,30.)*.14)*e3;
        o+=vec3(.5,.06,.02)*pu*uGlow*smoothstep(ps,0.,pr)*.6;                                  // something behind the pupil
        float fd=length(cameraPosition-vW); o=mix(vec3(.0012,.0035,.0045),o,exp(-uFog*uFog*fd*fd));
        gl_FragColor=vec4(o,1.); }` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 160, 120), mat); m.frustumCulled = false; return { mesh: m, uniforms };
}
export const finalPass = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFear: { value: 0 }, uBeat: { value: 0 }, uHit: { value: 0 }, uHold: { value: 0 }, uBlack: { value: 1 }, uRed: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime,uFear,uBeat,uHit,uHold,uBlack,uRed,uAspect;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 c=vUv-.5; float r2=dot(c,c); vec2 u=.5+c*(1.-.05*r2-.022*uBeat*uFear); u.x+=uHit*.007*sin(vUv.y*40.+uTime*60.);
      float ca=.0012+.0045*uFear*r2*4.+.02*uHit; vec3 o=vec3(texture2D(tDiffuse,u+c*ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-c*ca).b);
      if(uHold>.01){ vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; b+=texture2D(tDiffuse,u+vec2(cos(a)/uAspect,sin(a))*.012*uHold*(.2+r2*5.)).rgb; } o=mix(o,b/8.,uHold*smoothstep(.02,.3,r2)); }
      float l=dot(o,vec3(.3,.6,.1)); o=mix(o,vec3(l)*vec3(.8,.95,1.),.22+.3*uHold);
      o*=1.-smoothstep(.12-.05*uBeat*uFear,.62-.16*uFear-.14*uHold,r2*1.35)*(.82+.18*uFear); o+=vec3(.09,0.,0.)*uBeat*uFear*smoothstep(.1,.5,r2);
      o+=(h(vUv*vec2(1920.,1080.)+fract(uTime)*91.)-.5)*(.018+.03*l); o=mix(o,vec3(.16,0.,0.)*(.4+l),uRed); gl_FragColor=vec4(max(o,0.)*(1.-uBlack),1.); }` };
