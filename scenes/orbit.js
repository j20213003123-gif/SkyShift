/* SkyShift V2: Earth watch, heliocentric orrery and blue-hour orbital flight.
 * Surface maps © Solar System Scope, CC BY 4.0. See assets/orbit-CREDITS.md.
 * All orbital parameters and speeds here are for art direction, not ephemerides.
 * The sky is a tangent view, the clouds have a separate drift and the station
 * moves in front of the limb. Its pass begins and ends outside the viewport.
 */
(function () {
  'use strict'
  const W = 1600, H = 1000, PI = Math.PI, TAU = PI*2
  const {sin,cos} = Math
  const asset = n => {
    const file='assets/orbit-'+n
    return window.skyTexture?.(file)||file
  }
  const scenes = window.SkyScenes = window.SkyScenes || {}
  const vertex = `#version 300 es
    uniform vec4 rect;
    out highp vec2 p;
    void main(){
      vec2 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
      p=rect.xy+rect.zw*uv;
      gl_Position=vec4(p*vec2(.00125,-.002)+vec2(-1,1),0.,1.);
    }`
  const core = `#version 300 es
    precision highp float;
    in vec2 p;
    out vec4 color;
    uniform float t;
    uniform sampler2D atlas;
    const float tau=6.28318530718;
    float sat(float x){return clamp(x,0.,1.);}
    float sq(float x){return x*x;}
    float hash(vec2 x){
      vec3 v=fract(vec3(x.xyx)*vec3(0.1031,0.1030,0.0973));
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float noise(vec2 a){
      vec2 n=floor(a),f=fract(a);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(n),hash(n+vec2(1,0)),f.x),
                 mix(hash(n+vec2(0,1)),hash(n+1.),f.x),f.y);
    }
    vec3 sky(float exposure){
      vec2 drift=vec2(48.*sin(t*.009),27.*sin(t*.011));
      vec2 q=p+drift;
      vec2 uv=(q-vec2(800,500))/vec2(2240,1120);
      vec3 st=texture(atlas,uv+vec2(.48,.5)).rgb;
      vec3 c=vec3(.004,.009,.018)+st*exposure;
      vec2 cell=floor(q/29.);
      vec2 offset=fract(q/29.)*29.-vec2(2.)-25.*vec2(hash(cell),hash(cell+221.3));
      float h=hash(cell-54.);
      float d=dot(offset,offset);
      float hot=smoothstep(.7,1.,h);
      float pin=(.14+.84*hot)*exp(-d/(.24+.68*hot))+.066*hot*exp(-d/6.);
      c+=pin*mix(vec3(.55,.75,1),vec3(1,.85,.68),hash(cell+12.2))*(.88+.12*sin(t*(.3+hot)+h*100.));
      c*=.6+.4*smoothstep(0.,500.,p.y+p.x*.24);
      return c;
    }
  `
  // The sphere is deliberately much larger than the viewport. Its tangent is the horizon.
  const earth = core + `
    uniform sampler2D dayMap, nightMap, cloudMap, moonMap;
    // A crescent rises behind the limb on some passes. The planet occludes
    // the moon analytically; the glow of Earth's atmosphere is drawn last.
    vec3 moon(vec3 skyColor){
      float u=mod(t+50.,570.);
      vec2 center=vec2(306.+u*1.52,977.-u*2.4);
      vec2 q=(p-center)/43.;
      float d=length(q);
      if(d>1.04)return skyColor;
      float z=sqrt(max(0.,1.-d*d));
      vec2 st=.5+vec2(atan(q.x,max(z,.0001)),2.*asin(clamp(q.y,-1.,1.)))/tau;
      vec3 grey=texture(moonMap,st).rgb;
      vec3 ray=normalize(vec3(1.,-.14,-.63));
      float light=max(0.,dot(ray,vec3(q,z)));
      vec3 disk=grey*(vec3(.076,.102,.16)+vec3(1.54,1.38,1.23)*pow(light,.58));
      return mix(disk,skyColor,smoothstep(.98,1.02,d));
    }
    vec3 planet(vec2 n,float dist,float sunX){
      float z=sqrt(max(.000001,1.-dot(n,n)));
      vec2 tangent=vec2(.947,.321);
      float east=dot(tangent,n), north=dot(vec2(-tangent.y,tangent.x),n);
      float lat=asin(clamp(north*.925-z*.38,-1.,1.));
      float lon=atan(east*1.26,north*.38+z*.925)+.183-.0014*t;
      vec2 uv=.5+vec2(lon,-2.*lat)/tau;
      vec3 day=texture(dayMap,uv).rgb;
      float city=texture(nightMap,uv).r;
      float halo=textureLod(nightMap,uv,2.8).r;
      vec2 tc=uv+vec2(.012-.000012*t,.0);
      float cloud=texture(cloudMap,tc).r;
      float shadow=texture(cloudMap,tc+vec2(.00035,.0007)).r;
      float water=smoothstep(-.01,.08,day.b-day.r);
      float altitude=max(0.,-dist);
      float rim=exp(-altitude/66.);
      float dawn=exp(-sq((p.x-sunX)*.00148));
      float grazing=exp(-altitude*.0035)*(.38+.62*dawn);
      // Blue-hour ocean, warm light pollution, cloud relief and low-angle sunlight.
      vec3 c=mix(vec3(.025,.055,.083)+day*vec3(.085,.136,.21),vec3(.003,.025,.055),water);
      c*=1.-.52*shadow;
      c+=vec3(.009,.083,.205)*(grazing+rim*.38);
      float detail=noise(uv*vec2(17100.,9100.));
      float windows=mix(.11,1.,smoothstep(.25,.68,detail));
      float emissive=smoothstep(.079,1.,city)*windows;
      c+=(vec3(1.26,.765,.337)*emissive+vec3(.57,.22,.079)*max(0.,halo-.075))*
         (1.-.78*cloud)*(1.-.95*rim);
      vec3 snow=vec3(.155,.282,.43)*(.6+grazing*1.14);
      float cuts=max(0.,cloud-shadow*.94);
      snow+=vec3(.84,.41,.17)*(.21*grazing+.54*rim);
      c=mix(c,snow,cloud*(.58+.29*grazing))+
        cuts*(vec3(.136,.21,.32)+vec3(1.,.65,.36)*(grazing+rim)*.73);
      c+=vec3(.047,.091,.093)*rim + vec3(.88,.36,.101)*exp(-altitude*.116)*(.43+.5*dawn);
      return c;
    }
    void main(){
      const float R=3450.;
      vec2 center=vec2(2200.+12.*sin(t*.013),3615.+6.*cos(t*.019));
      vec2 fromCenter=(p-center)*vec2(1,-1);
      float dist=length(fromCenter)-R;
      float sunX=1220.+130.*sin(t*.01);
      float rise=7.+9.*sin(t*.043);
      float sunY=center.y-sqrt(R*R-sq(sunX-center.x))-rise;
      vec2 f=p-vec2(sunX,sunY);
      float d=length(f);
      vec3 c;
      if(dist<0.){
        c=planet(fromCenter/R,dist,sunX);
      } else {
        c=moon(sky(.28));
        c+=vec3(.13,.38,.72)*exp(-dist*.143)+vec3(.019,.094,.23)*exp(-dist*.068);
      }
      c+=vec3(.47,.42,.20)*exp(-abs(dist)*.31)+vec3(.19,.106,.071)*exp(-abs(dist)*.082-d*.0016);
      float rays=0.;
      if(d<340.){
        vec2 g=f;
        for(int i=0;i<4;i++){
          rays+=exp(-abs(g.y)*.43/(1.+.026*d)-d*.021);
          g=mat2(.7071,.7071,-.7071,.7071)*g;
        }
      }
      float glow=exp(-d*.0068)*.19+exp(-d*.021)*.53+exp(-d*.083)*1.;
      c+=vec3(1,.53,.24)*(glow+rays*.32)*smoothstep(-220.,18.,dist);
      c+=vec3(1,.94,.76)*exp(-d*.079);
      c+=vec3(1,.91,.85)*(1.-smoothstep(9.,13.,d))*smoothstep(-2.,1.,dist);
      c+=vec3(.37,.22,.1)*exp(-abs(f.y)*.7-d*.008);
      c+=vec3(.7,.94,1.)*(hash(p)-.5)*(.006+.013*step(0.,-dist));
      color=vec4(c,1);
    }
  `

  // Oblique flight. The visible horizon is the intersection of the sphere
  // with its sky. Reproject each sample before looking up the surface and
  // sun-shadow textures. The curved terminator travels over land and water.
  const flyover = core + `
    uniform sampler2D dayMap, nightMap, cloudMap, moonMap;
    mat2 rotate(float a) {
      return mat2(cos(a),sin(a),-sin(a),cos(a));
    }
    vec2 geographic(vec3 n) {
      vec2 axis=rotate(.32+.024*sin(.018*t))*n.xy;
      vec2 north=rotate(.44+.075*sin(.021*t))*vec2(axis.y,n.z);
      float lat=asin(clamp(north.x,-1.,1.));
      float lon=atan(axis.x,north.y)+2.10+.012*t;
      return .5+vec2(lon,-2.*lat)/tau;
    }
    vec3 surface(vec3 n,float d,vec3 sun,float nearSun) {
      vec2 uv=geographic(n);
      vec2 uvCloud=uv+vec2(.014-.00018*t,.008+.00005*t);
      vec3 pigment=texture(dayMap,uv).rgb;
      float cloud=texture(cloudMap,uvCloud).r;
      float shade=texture(cloudMap,uvCloud+vec2(-.00042,-.00077)).r;
      float cities=texture(nightMap,uv).r;
      float glow=textureLod(nightMap,uv,2.55).r;
      float lum=dot(n,sun);
      float day=smoothstep(-.17,.41,lum);
      float dusk=exp(-sq((lum-.075)*5.7));
      float water=smoothstep(-.015,.07,pigment.b-pigment.r);
      float shadeLight=max(0.,cloud-shade*.86);
      float edges=max(0.,shade-cloud);
      float haze=exp(-d*.004);
      float rim=exp(-d*.026);
      float grain=noise(uv*vec2(12500,6800));
      vec3 ground=pigment*vec3(.82,.86,.88)*(.74+.38*grain);
      ground=mix(ground,vec3(.004,.052,.105)+.35*pigment,water);
      vec3 base=mix(vec3(.013,.036,.065)+vec3(.1,.14,.2)*ground,ground,day);
      base*=1.-.58*shade;
      vec3 halfVector=normalize(sun+vec3(0,0,1));
      float shine=max(0.,dot(n,halfVector));
      float path=exp(-sq((n.x+.07)*8.5)-sq((n.y-.81)*7.2));
      base+=vec3(1.,.715,.365)*(.29*pow(shine,45.)+.89*pow(shine,482.)+.83*path)*
           (.55+.7*grain)*water*(1.-.89*cloud);
      // Night-side clusters and bloom. A second octave defines city cores.
      float lit=pow(max(.0,cities-.038),1.05)*(.27+.96*smoothstep(.2,.75,grain));
      base+=(vec3(1.63,.975,.435)*lit+vec3(.81,.312,.101)*max(0.,glow-.05))*
        (1.-smoothstep(-.26,.08,lum))*(1.-cloud*.65);
      // Relief comes from an offset shadow sample and fine, surface-locked
      // details. Both layers advance at a different speed from the coast.
      vec3 snow=mix(vec3(.064,.112,.20),vec3(.83,.846,.88),day);
      snow+=vec3(.305,.139,.056)*dusk;
      snow*=.8+.24*grain-.38*edges;
      base=mix(base,snow,sat(cloud*1.1));
      base+=shadeLight*vec3(.56,.5,.42)*(.26+day);
      base+=vec3(.032,.145,.273)*(.16+.42*day+.8*haze);
      base+=vec3(.14,.24,.41)*rim*(.1+.8*day);
      base+=vec3(.58,.25,.101)*nearSun*exp(-d*.0104);
      vec3 high=max(vec3(0),base-.62);
      base-=high-high/(1.+high*2.6);
      return base;
    }
    void main(){
      const float R=1490.;
      float roll=.049*sin(t*.026);
      vec2 p0=rotate(roll)*(p-vec2(800,500))+vec2(800,500);
      vec2 center=vec2(485.+27.*cos(.021*t),1770.+32.*sin(.044*t));
      vec2 point=(p0-center)*vec2(1,-1);
      float dist=length(point)-R;
      float sx=357.+65.*cos(t*.044);
      vec2 sunPoint=vec2(sx,center.y-sqrt(R*R-sq(sx-center.x))-29.-15.*sin(.056*t));
      vec2 dz=p0-sunPoint;
      float d=length(dz);
      float nearSun=exp(-sq((p0.x-sx)/410.));
      vec3 c;
      if(dist<=.0){
        vec2 pt=point/R;
        vec3 normal=vec3(pt,sqrt(max(0.,1.-dot(pt,pt))));
        vec3 sun=normalize(vec3(-.53+.105*sin(.023*t),.67,-.61));
        c=surface(normal,-dist,sun,nearSun);
      }else{
        c=sky(.63)*vec3(.81,.97,1.24);
        float moonX=912.+102.*sin(t*.012);
        vec2 b=(p0-vec2(moonX,175.+18.*sin(.013*t)))/35.;
        if(length(b)<1.02){
          float z=sqrt(max(.0001,1.-dot(b,b)));
          float phase=max(0.,dot(vec3(b,z),normalize(vec3(-1.,.265,-.62))));
          vec2 st=.5+vec2(atan(b.x,z),2.*asin(clamp(b.y,-1.,1.)))/tau;
          vec3 lunar=texture(moonMap,st).rgb*(vec3(.034,.05,.077)+vec3(1.72,1.47,1.19)*sqrt(phase));
          c=mix(lunar,c,smoothstep(.968,1.012,length(b)));
        }
        c+=vec3(.08,.36,.85)*exp(-dist*.096)+vec3(.035,.118,.253)*exp(-dist*.032);
        c+=vec3(.02,.106,.196)*exp(-sq((dist-16.)*.6));
      }
      c+=vec3(.65,.87,1.)*exp(-abs(dist)*.31);
      c+=vec3(1.,.75,.452)*nearSun*exp(-abs(dist)*.044);
      c+=vec3(1.,.54,.174)*(.21*exp(-d*.0054)+.62*exp(-d*.018)+1.48*exp(-d*.049));
      c+=vec3(1.,.91,.735)*(1.-smoothstep(15.,19.,d));
      if(d<464.){
        vec2 ray=dz;
        for(int i=0;i<4;i++){
          c+=vec3(.54,.36,.21)*exp(-abs(ray.y)*.48/(1.+.041*d)-d*.015);
          ray=rotate(.785398)*ray;
        }
      }
      c+=vec3(.57,.49,.35)*exp(-abs(dz.y)*.489-d*.003);
      color=vec4(c+(hash(gl_FragCoord.xy)-.5)*.008,1.);
    }
  `

  const orbits = [178,244,312,386,493,615,733,829]
  const radii = [10,19,30,16,89,73,30,33]
  const speed = [.036,.022,.015,.011,.0063,.004,.003,.002]
  const phase = [.17,2.67,-.875,3.86,.64,-.586,2.42,-2.46]
  const lean = [0,.05,-.39,-.44,.052,-.46,-1.33,-.5]
  const solarSky = core + `
    uniform float radii[8];
    void main(){
      vec3 c=sky(.93)*vec3(.83,.94,1.19);
      vec2 q=p-vec2(800,540);
      vec2 a=mat2(.95,.312,-.312,.95)*q;
      float d=length(a);
      a.y/=.415;
      float r=length(a), w=max(fwidth(r),1.);
      float lanes=0.;
      for(int i=0;i<8;i++){
        float ring=abs(r-radii[i])/w;
        lanes+=1.-smoothstep(.0,.8,ring);
      }
      c+=vec3(.58,.58,.57)*lanes*.248;
      if(abs(r-432.)<46.){
        float m=atan(a.y,a.x)*436.-t*3.9;
        vec2 belt=vec2(m,r)*.32;
        vec2 id=floor(belt);
        float fac=exp(-sq((r-432.)*.057));
        vec2 point=fract(belt)-vec2(hash(id*.72),hash(id+611.3));
        float dust=exp(-dot(point,point)*12.)*sq(hash(id))*fac;
        c+=vec3(1,.87,.7)*(dust*.58+fac*.02);
      }
      c+=vec3(1,.49,.15)*(.46*exp(-d*.006)+.057*exp(-d*.002));
      c+=vec3(.69,.26,.1)*exp(-abs(q.y)*.032-d*.005);
      c+=vec3(1,.86,.75)*(hash(p)-.5)*.009;
      color=vec4(c,1);
    }
  `
  const sphere = core + `
    uniform sampler2D surface,ringTex,cloudTex;
    uniform vec4 sphere;
    uniform vec4 axis;
    uniform vec3 key;
    const vec3 ambient=vec3(.012,.018,.029);
    vec4 photosphere(vec2 q,float r){
      if(r<=1.){
        float z=sqrt(max(0.,1.-r*r));
        vec2 st=vec2(atan(q.x,z),2.*asin(q.y))/tau+.5;
        st.x+=.0028*t;
        vec3 f=texture(surface,st).rgb;
        float b=dot(f,vec3(.57,.36,.07));
        b+=.075*noise(q*43.+t*.025)+.035*noise(q*88.);
        vec3 sun=mix(vec3(1,.24,.012),vec3(1,.96,.68),smoothstep(.26,.88,b)*(.46+.54*z));
        return vec4(sun+vec3(.28,.12,.025)*(1.-z),1);
      }
      float h=r-1.;
      float a=atan(q.y,q.x);
      vec2 v=normalize(q);
      float flames=1.34*noise(v*26.-vec2(.02*t,h*9.+t*.06))+.62*noise(v*110.-h*6.);
      float feather=noise(v*8.+t*.028);
      float ray=noise(v*225.);
      float halo=exp(-h*1.36)*(.12+.195*feather+.065*ray)+exp(-h*5.)*.55;
      vec3 c=vec3(1,.26,.028)*halo+vec3(1,.54,.11)*exp(-h*24.)*(flames*.89+.23);
      c+=vec3(.72,.29,.036)*smoothstep(1.17,1.44,flames)*exp(-h*8.);
      c*=1.-smoothstep(1.35,1.9,h);
      return vec4(c,0);
    }
    void main(){
      vec2 q=(p-sphere.xy)/sphere.z;
      float r=length(q);
      if(sphere.w<0.){color=photosphere(q,r);return;}
      vec2 b=mat2(axis.x,-axis.y,axis.y,axis.x)*q;
      float aa=1./sphere.z;
      vec4 c=vec4(0.);
      float z=sqrt(max(0.,1.-dot(b,b)));
      vec3 light=normalize(key);
      vec3 ln=vec3(mat2(axis.x,-axis.y,axis.y,axis.x)*light.xy,light.z);
      if(r<1.+aa){
        vec3 n=vec3(b,z);
        vec2 st=vec2(atan(b.x,max(z,.0001)),2.*asin(clamp(b.y,-1.,1.)))/tau+.5;
        st.x+=axis.z;
        vec3 pigment=texture(surface,st).rgb;
        if(sphere.w==2.){
          float clouds=texture(cloudTex,st+vec2(.0002*t,.0)).r;
          pigment=mix(pigment,vec3(.93,.98,1.),clouds*.91);
        }
        float lambert=dot(n,ln);
        float scatter=pow(sat(1.-z),3.6)*smoothstep(-.45,.71,lambert);
        float lit=pow(sat(lambert+.04),.54);
        float shade=1.;
        if(sphere.w==5.){
          vec3 k=vec3(0.,-.94,.341);
          float a=-dot(k,n)/dot(k,ln);
          float u=length(n+a*ln);
          float aa=max(.018,abs(dot(k,ln))*.53);
          if(a>0.&&u>1.16&&u<2.31)shade=1.-.66*smoothstep(.018,.16,aa)*textureLod(ringTex,vec2((u-1.16)/1.15,.5),3.).a;
        }
        vec3 surfaceColor=pigment*(.134+lit*shade*vec3(1.17,1.08,1.01))+ambient;
        vec3 air=normalize(pigment+vec3(.22,.26,.33));
        surfaceColor+=air*scatter*.63+vec3(1,.58,.25)*scatter*.27;
        float mask=1.-smoothstep(1.-aa*.65,1.+aa*.65,r);
        c=vec4(mask*surfaceColor,mask);
      }
      if(sphere.w==5.||sphere.w==6.){
        float k=sphere.w==5.?.34:.22;
        vec3 point=vec3(b,b.y*sqrt(1.-k*k)/k);
        float u=length(point);
        if((point.z>z||r>1.) && u>1.16 && u<2.31){
          float pos=(u-1.16)/1.15;
          vec4 band=texture(ringTex,vec2(pos,.5));
          float coverage=band.a;
          if(sphere.w==6.)coverage*=.22;
          float side=dot(-point,ln);
          float shade=(side>0.)?smoothstep(.86,1.14,length(point+ln*side)):1.;
          vec3 tint=band.rgb*vec3(1.11,1.,.91)*(.15+.94*shade);
          c=vec4(tint*coverage,coverage)+c*(1.-coverage);
        }
      }
      color=c;
    }
  `

  const common = ['2k_stars_milky_way.jpg']
  const maps = solar => common.concat(solar ?
    ['sun','mercury','venus_atmosphere','earth_daymap','mars','jupiter','saturn','uranus','neptune','moon','saturn_ring_alpha','earth_clouds']
      .map(n => '2k_'+n+(n.endsWith('alpha')?'.png':'.jpg')) :
    ['2k_earth_daymap.jpg','8k_earth_nightmap.jpg','8k_earth_clouds.jpg','2k_moon.jpg'])
  function bodies(t) {
    const list=[{x:800,y:540,z:0,r:113,id:-1,spin:t*.001,tilt:0}]
    for(let id=0;id<8;id++){
      const a=phase[id]+t*speed[id], R=orbits[id]
      const u=cos(a)*R, v=sin(a)*R, z=v*.91
      const x=800+.95*u+.312*v*.415, y=540-.312*u+.95*v*.415
      const r=radii[id]*(1+.00048*z)
      const spin=t*(id===4?.005:.0017)+(id===2?-.13:.22)
      list.push({x,y,z,r,id,spin,tilt:lean[id]})
      if(id===2 || id===4 || id===5){
        const n=id===2?1:id===4?3:2
        for(let j=0;j<n;j++){
          const a=t*(.053-j*.009)+.8+3.7*j+id
          const R=r*(id===5?2.65:1.63)+12*j
          const u=R*cos(a), v=R*sin(a)*.36
          const tilt=id===5?-.41:-.23
          list.push({x:x+u*cos(tilt)-v*sin(tilt),y:y+u*sin(tilt)+v*cos(tilt),
            z:z+R*sin(a),r:(id===2?5.6:4.2+j),id:8,spin:a*.13,tilt})
        }
      }
    }
    return list.sort((a,b)=>a.z-b.z)
  }

  function program(gl, vs, fs, owned) {
    const prog=gl.createProgram()
    owned.push(()=>gl.deleteProgram(prog))
    for(const [source,type] of [[vs,gl.VERTEX_SHADER],[fs,gl.FRAGMENT_SHADER]]){
      const sh=gl.createShader(type)
      gl.shaderSource(sh,source);gl.compileShader(sh)
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
        const info=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw new Error(info)
      }
      gl.attachShader(prog,sh);gl.deleteShader(sh)
    }
    gl.linkProgram(prog)
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog))
    const loc={}
    for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(prog,i).name.replace('[0]','')
      loc[name]=gl.getUniformLocation(prog,name)
    }
    return {loc,bind(){gl.useProgram(prog)},prog}
  }
  function prepare(gl,solar,images,owned,flight) {
    const max=gl.getParameter(gl.MAX_TEXTURE_SIZE)
    // Avoid keeping eight full-resolution 2K planets resident when the largest
    // of them covers under 240 px. Preserve 8K detail on the orbital horizon.
    const reduced=solar&&document.createElement('canvas')
    images.forEach((img,id)=>{
      if (solar && id!==0 && id!==11) {
        reduced.width=([1,5,6].includes(id)?1024:512)
        reduced.height=reduced.width/2
        const context=reduced.getContext('2d')
        context.imageSmoothingQuality='high'
        context.drawImage(img,0,0,reduced.width,reduced.height)
        img=reduced
      }
      if(img.width>max)throw new Error('Texture limit '+max)
      const tex=gl.createTexture()
      owned.push(()=>gl.deleteTexture(tex))
      gl.activeTexture(gl.TEXTURE0+id)
      gl.bindTexture(gl.TEXTURE_2D,tex)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      const gray=!solar && (id===2||id===3)
      gl.texImage2D(gl.TEXTURE_2D,0,gray?gl.R8:gl.RGBA8,gray?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,img)
      gl.generateMipmap(gl.TEXTURE_2D)
      const err=gl.getError()
      if(err)throw new Error('Texture '+id+' failed ('+err+')')
    })
    if (reduced)reduced.width=reduced.height=1
    const bg=program(gl,vertex,solar?solarSky:(flight?flyover:earth),owned)
    const body=solar&&program(gl,vertex,sphere,owned)
    const craft=!solar&&spacecraft(gl,owned,flight)
    gl.viewport(0,0,gl.canvas.width,gl.canvas.height)
    bg.bind()
    gl.uniform1i(bg.loc.atlas,0)
    gl.uniform4f(bg.loc.rect,0,0,W,H)
    if(solar){
      gl.uniform1fv(bg.loc.radii,orbits)
      body.bind()
      gl.uniform1i(body.loc.ringTex,11)
      gl.uniform1i(body.loc.cloudTex,12)
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    } else {
      gl.uniform1i(bg.loc.dayMap,1)
      gl.uniform1i(bg.loc.nightMap,2)
      gl.uniform1i(bg.loc.cloudMap,3)
      gl.uniform1i(bg.loc.moonMap,4)
    }
    return (t,env,backgroundOnly)=>{
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
      gl.disable(gl.BLEND)
      gl.disable(gl.DEPTH_TEST)
      gl.bindVertexArray(null)
      bg.bind()
      gl.uniform1f(bg.loc.t,t)
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      if(backgroundOnly)return
      if(!solar){craft(t,env);return}
      gl.enable(gl.BLEND)
      body.bind()
      const u=body.loc
      gl.uniform1f(u.t,t)
      for (const {x,y,r,id,tilt,spin,z} of bodies(t)){
        const size=r*(id===-1?2.91:id===5||id===6?2.4:1)+2
        gl.uniform4f(u.rect,x-size,y-size,size*2,size*2)
        gl.uniform4f(u.sphere,x,y,r,id)
        gl.uniform4f(u.axis,cos(tilt),sin(tilt),spin,0)
        gl.uniform3f(u.key,800-x,540-y,-z*.65)
        gl.uniform1i(u.surface,id+2)
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      }
    }
  }

  // Draw a purpose-built modular orbital observatory. The appendages and bus
  // have separate local coordinates; shader articulation happens before yaw.
  const hullVS = `#version 300 es
    in vec3 xyz,paint;
    in vec2 uv;
    in float coating,hinge;
    uniform float t;
    uniform vec3 attitude;
    uniform vec3 target;
    out vec3 pigment,world;
    out vec2 param;
    flat out float material;
    mat2 rot(float a){
      return mat2(cos(a),sin(a),-sin(a),cos(a));
    }
    void main(){
      vec3 v=xyz;
      if (abs(hinge)<.5 && abs(v.x)<56.) v.z*=1.15;
      if(abs(hinge)>.5)v.yz=rot(.17+.17*sin(t*.057+hinge*.54))*v.yz;
      v.xz=rot(-attitude.y)*v.xz;
      v.yz=rot(attitude.x)*v.yz;
      v.xy=rot(attitude.z)*v.xy;
      world=v;
      float perspective=2200./(2200.-v.z);
      vec2 p=target.xy+vec2(1,-1)*v.xy*perspective*target.z;
      gl_Position=vec4(p*vec2(.00125,-.002)+vec2(-1,1),-v.z/550.,1.);
      pigment=paint;param=uv;material=coating;
    }`
  const hullFS = `#version 300 es
    precision highp float;
    in vec3 pigment,world;
    in vec2 param;
    flat in float material;
    uniform float t;
    out vec4 color;
    float grid(vec2 p,float pixels){
      vec2 edge=abs(fract(p+.5)-.5);
      vec2 w=edge/max(fwidth(p),vec2(.0001));
      return 1.-smoothstep(0.,pixels,min(w.x,w.y));
    }
    float hash(vec2 p){return fract(sin(dot(p,vec2(19.378,27.517)))*1731.173);}
    void main(){
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      vec3 view=normalize(vec3(0,0,2200)-world);
      if(dot(n,view)<0.)n*=-1.;
      vec3 light=normalize(vec3(.46,1.,-.31));
      float key=max(0.,dot(n,light));
      float fill=max(0.,dot(n,normalize(vec3(-.54,.63,1.))));
      float glint=pow(max(0.,dot(n,normalize(view+light))),22.);
      vec3 p=pigment;
      float spec=.18;
      float grain=hash(floor(gl_FragCoord.xy));
      if(material==1.){
        vec2 cell=param*vec2(10,6);
        p+=vec3(.018,.043,.066)*hash(floor(cell));
        p+=grid(cell,.88)*vec3(.15,.17,.22);
        p+=grid(param,1.45)*vec3(.68,.47,.19);
        p*=vec3(.68,.76,.835);
        spec=.038;
      } else if(material==2.){
        float seam=grid(param,.94);
        p*=1.-.67*seam;
        vec2 bolt=min(param,1.-param);
        p*=1.-.55*(1.-smoothstep(.03,.065,length((bolt-.08)*vec2(1.,.62))));
        p+=vec3(.17)*smoothstep(.9,.96,param.y);
        p*=.85+.15*smoothstep(0.,.24,min(param.x,1.-param.x));
      } else if(material==3.){
        p+=vec3(.013,.046,.073)*(n.y+.4);
        p+=vec3(.88,.69,.42)*grid(param,1.);
        spec=.83;
      } else if(material==4.){
        p*=.65+.51*hash(floor(param*vec2(4.,7.)));
        spec=.91;
      } else if(material==5.){
        color=vec4(p*(.7+1.2*pow(max(0.,cos(t*3.12)),18.)),1);return;
      }
      vec3 direct=vec3(1.,.91,.77)*key*1.14;
      vec3 bounce=vec3(.235,.302,.46)*max(0.,-n.y)*.8+vec3(.48,.56,.72)*fill*.85;
      vec3 c=p*(direct+bounce+vec3(.19,.206,.242));
      c+=spec*glint*vec3(1,.87,.68);
      c+=pow(1.-max(0.,dot(n,view)),4.)*vec3(.19,.21,.24);
      vec3 high=max(c-.74,vec3(0.));
      color=vec4(c-high+high/(1.+high*3.45)+vec3(.033)*(grain-.5),1);
    }`

  function vehicle(flight){
    const data=[]
    const ivory=0xe3e0d8,white=0xfff9eb,gun=0x565a62,steel=0x9a9ba0,deep=0x20252c,gold=0xc98937,
      amber=0xf39b31,ink=0x080f17,silver=0xb7b9bf
    let hinge=0
    function quad(a,b,c,d,color,mat=0){
      const rgb=[(color>>16)/255,(color>>8&255)/255,(color&255)/255]
      const put=(v,u,w)=>data.push(...v,...rgb,u,w,mat,hinge)
      put(a,0,0);put(b,1,0);put(c,1,1)
      put(a,0,0);put(c,1,1);put(d,0,1)
    }
    function box(x,y,z,w,h,l,c,mat=0){
      const lo=x-w/2,hi=x+w/2,d=y-h/2,u=y+h/2,a=z-l/2,b=z+l/2
      quad([lo,d,a],[hi,d,a],[hi,u,a],[lo,u,a],c,mat)
      quad([lo,d,b],[hi,d,b],[hi,u,b],[lo,u,b],c,mat)
      quad([lo,d,a],[lo,d,b],[lo,u,b],[lo,u,a],c,mat)
      quad([hi,d,a],[hi,d,b],[hi,u,b],[hi,u,a],c,mat)
      quad([lo,u,a],[hi,u,a],[hi,u,b],[lo,u,b],c,mat)
      quad([lo,d,a],[hi,d,a],[hi,d,b],[lo,d,b],c,mat)
    }
    function rod(a,b,r,c){
      const unit=v=>{let l=Math.hypot(...v);return v.map(x=>x/l)}
      const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
      const v=unit(a.map((x,i)=>b[i]-x))
      const x=unit(cross(v,Math.abs(v[2])>.91?[0,1,0]:[0,0,1]))
      const y=cross(v,x)
      const pt=(p,i)=>p.map((s,j)=>s+r*(x[j]*cos(i*PI/2)+y[j]*sin(i*PI/2)))
      for(let i=0;i<4;i++)quad(pt(a,i),pt(b,i),pt(b,i+1),pt(a,i+1),c)
    }
    function drum(z0,z1,r,s,c,mat=0,N=18,ox=0,oy=0){
      const angle=i=>(i-.5)*TAU/N
      const pt=(z,r,i)=>[ox+r*sin(angle(i)),oy+r*cos(angle(i)),z]
      for(let i=0;i<N;i++){
        let [color,m]=typeof c==='function'?c(i,N):[c,mat]
        quad(pt(z0,r,i),pt(z1,s,i),pt(z1,s,i+1),pt(z0,r,i+1),color,m)
      }
    }
    // Aft docking hub and pressurised service modules.
    drum(-143,61,29,29,deep)
    drum(-146,-119,20,31,gun,2)
    drum(-132,-127,29,31,gold,4)
    drum(-123,-117,34,39,silver,2)
    drum(-117,-111,39,39,gun)
    drum(-111,-78,38,38,i=>[(i%4===2)?steel:ivory,2])
    drum(-112,-109,40,40,white)
    drum(-78,-73,39,40,gold,4)
    drum(-73,-65,40,36,deep)
    drum(-68,-62,39,39,steel,2)
    drum(-60,-26,36,36,i=>[i%3?gun:steel,2])
    drum(-27,-22,38,38,silver)
    drum(-22,8,39,39,ivory,2)
    drum(8,15,40,40,deep,2)
    drum(14,18,41,41,steel)
    drum(18,44,40,40,ivory,2)
    drum(44,47,41,41,amber)
    drum(47,63,40,36,ivory,2)
    drum(63,88,36,27,i=>[(i===0||i===1||i===17||i===16||i===2)?ink:white,
      i<3||i>15?3:2])
    drum(88,104,27,17,ivory,2)
    drum(104,107,17,17,gun)
    drum(107,109,17,11,silver)
    drum(108,112,11,10,deep)
    drum(112,113,10,0,ink)
    for(let i=0;i<12;i++){
      const a=TAU*i/12,x=sin(a),y=cos(a)
      rod([x*38,y*38,-78],[x*37,y*37,-53],1.35,steel)
      rod([x*35,y*35,-114],[x*35,y*35,-124],1.1,gold)
      rod([x*38,y*38,9],[x*40,y*40,18],1.1,gun)
      if(i%3!==0) {
        drum(-54,-37,5.7,5.7,ivory,0,8,x*37,y*37)
        drum(-37,-33,5.7,1.5,gun,0,8,x*37,y*37)
        drum(-41,-39,6.,6.,gold,0,8,x*37,y*37)
      }
    }
    for(const s of [-1,1]){
      box(0,s*40,-6,24,10,18,gun,2)
      box(0,s*46,-6,20,4,16,ivory,2)
      rod([0,s*48,-6],[0,s*63,-15],1.6,gold)
      rod([0,s*63,-15],[0,s*65,-43],.83,steel)
      rod([0,s*63,-15],[0,s*67,13],.83,steel)
      box(0,s*61,-15,7,5,5,white)
      box(s*37,0,-1,17,24,27,deep)
      box(s*47,0,-1,5,21,20,steel,2)
      box(s*54,0,-1,10,14,16,gold,4)
      // Open truss, hinges, cable runs.
      for(const dir of [-1,1])for(const side of [-1,1]){
        const a=dir*4,b=side*5
        rod([s*58,a,b],[s*113,a,b],1.35,steel)
        for(let i=0;i<3;i++){
          const p=58+17*i
          rod([s*p,a,b],[s*(p+17),-a,b],.72,silver)
        }
      }
      box(s*78,0,0,4,15,18,gun)
      box(s*97,0,0,6,20,20,ivory,2)
      hinge=s
      box(s*225,0,0,260,5,5,gold)
      for(let i=0;i<3;i++){
        const mid=s*(146+i*86)
        for(const bank of [-1,1]){
          const cz=bank*34
          box(mid,0,cz,84,1.7,59,0x13253d,1)
          for(let e of [-1,1]){
            rod([mid-42,0,cz+29.5*e],[mid+42,0,cz+29.5*e],1.03,gold)
            rod([mid+42*e,0,cz-29.5],[mid+42*e,0,cz+29.5],1.08,silver)
          }
          rod([mid-42,1.35,cz],[mid+42,1.35,cz],.54,steel)
          box(mid,1,cz,1.8,1.1,58,steel)
        }
      }
      box(360*s,0,0,6,6,7,s>0?0xf35427:0xd5f8ff,5)
      hinge=0
      for(const i of [0,1]){
        const z=-96+119*i
        box(s*30,24,z,13,10,18,gun,2)
        box(s*30,31,z,9,5,14,steel,2)
        rod([s*30,32,z],[s*38,49,z-4],1.2,silver)
        box(s*38,49,z-4,4.4,4,5,gold)
      }
    }
    if(flight){
      // Extra radiator outriggers, booms and a petalled tracking dish.
      for(const side of [-1,1]){
        const mx=side*70
        rod([mx,0,0],[mx,0,125],3,steel)
        box(mx,0,76,11,14,16,ivory,2)
        for(let i=0;i<4;i++){
          const x=side*(95+38*i)
          box(x,2,107,37.5,2,67,ivory,2)
          rod([x-18,4,108],[x+18,4,108],1,deep)
          for(let z of [74,140])rod([x-19,2,z],[x+19,2,z],1,gun)
        }
        rod([side*63,0,69],[side*112,1,109],1.32,gold)
        rod([side*88,0,4],[side*114,2,76],1.2,gold)
        for(let i=-1;i<=1;i++){
          const x=side*(109+45*i)
          box(x,2,74,3,3,4,steel)
        }
      }
      rod([0,32,-81],[0,93,-77],4,silver)
      rod([0,68,-76],[0,87,-45],3,gun)
      const point=(i,r,h)=>[sin(i*TAU/24)*r,89+cos(i*TAU/24)*r,-80+h]
      for(let i=0;i<24;i++){
        quad(point(i,0,0),point(i,19,3),point(i+1,19,3),point(i+1,0,0),silver)
        quad(point(i,19,3),point(i,33,10),point(i+1,33,10),point(i+1,19,3),ivory)
        rod(point(i,33,10),point(i+1,33,10),.91,white)
        if(i%8===0)rod(point(i,32,10),[0,89,-47],.74,deep)
      }
      box(0,89,-48,6,6,7,amber,4)
    }
    return new Float32Array(data)
  }

  function spacecraft(gl,owned,flight) {
    const frag=flight?hullFS.replace('vec3(.46,1.,-.31)','vec3(-.71,1.,-.44)'):hullFS
    const hull=program(gl,hullVS,frag,owned), u=hull.loc
    const vao=gl.createVertexArray(), buffer=gl.createBuffer(), geo=vehicle(flight)
    owned.push(()=>{gl.deleteBuffer(buffer);gl.deleteVertexArray(vao)})
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,geo,gl.STATIC_DRAW)
    for(const [name,count,offset] of [['xyz',3,0],['paint',3,3],['uv',2,6],['coating',1,8],['hinge',1,9]]){
      const n=gl.getAttribLocation(hull.prog,name)
      gl.vertexAttribPointer(n,count,gl.FLOAT,false,40,offset*4);gl.enableVertexAttribArray(n)
    }
    const count=geo.length/10
    return (t,env)=>{
      hull.bind()
      gl.bindVertexArray(vao)
      gl.enable(gl.DEPTH_TEST)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      const mx=(env.mx??.5)-.5, my=(env.my??.5)-.5
      gl.uniform1f(u.t,t)
      if(flight){
        const phase=((t+20)%57)/57
        const x=2110-2680*phase, y=554-350*phase+80*sin(phase*PI)
        const z=.26+.94*Math.exp(-Math.pow((phase-.49)/.22,2))
        gl.uniform3f(u.target,x+mx*8,y+my*6,z)
        gl.uniform3f(u.attitude,.675+.12*sin(t*.047),-.64+.54*sin((phase-.23)*5),-.25+.095*cos(t*.074))
      }else{
        gl.uniform3f(u.target,939+71*sin(.046*t)+mx*14,507+30*sin(.056*t)+my*10,1.14+.043*sin(.044*t))
        gl.uniform3f(u.attitude,.315+.105*sin(.028*t),.81+.13*sin(.038*t),.057+.10*sin(.027*t))
      }
      gl.drawArrays(gl.TRIANGLES,0,count)
    }
  }

  function resize(el,env={}){
    const width=Math.max(2,Math.round(env.w||W)), height=Math.max(2,Math.round(env.h||H))
    if(el.width===width && el.height===height)return false
    if(el.width!==width)el.width=width
    if(el.height!==height)el.height=height
    return true
  }
  function canvas(host){
    const el=document.createElement('canvas')
    el.width=W;el.height=H
    el.style.cssText='position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none'
    host.appendChild(el)
    return el
  }
  function image(name){
    const img=new Image()
    img.decoding='async'
    img.src=asset(name)
    return img
  }
  function rings2d(ctx,r,tilt,isSaturn,front){
    ctx.save()
    ctx.rotate(tilt)
    ctx.scale(r,r*(isSaturn?.335:.22))
    const bands=isSaturn?
      [[1.34,.21,'#826c5c77'],[1.66,.42,'#b49b7cb3'],[1.52,.11,'#d7c2a898'],[1.77,.18,'#e6cdaaa7'],
       [1.92,.044,'#714e3d87'],[2.078,.22,'#bca58dab'],[2.26,.031,'#e8dbb673']]:
      [[1.83,.045,'#9cafbc77'],[2.11,.02,'#76889d88']]
    for (const [radius,width,shade] of bands) {
      ctx.beginPath()
      ctx.arc(0,0,radius,front?0:PI,front?PI:TAU)
      ctx.strokeStyle=shade;ctx.lineWidth=width
      ctx.stroke()
    }
    ctx.restore()
  }
  function failSoft(host,solar,flight) {
    const el=canvas(host), ctx=el.getContext('2d')
    el.dataset.orbitMode='canvas'
    const backdrop=image(solar?'solar-baked.jpg':flight?'flyover-baked.jpg':'earth-baked.jpg')
    const vessel=!solar&&image('vehicle-baked.png')
    const textures=solar&&maps(true).slice(1).map(image)
    function paint(t,env){
      resize(el,env)
      ctx.setTransform(el.width/W,0,0,el.height/H,0,0)
      if(backdrop.naturalWidth)ctx.drawImage(backdrop,0,0,W,H)
      else {ctx.fillStyle='#030911';ctx.fillRect(0,0,W,H)}
      for(let i=0;i<84;i++){
        const x=(i*1069+5*sin(.027*t))%W, y=(i*401)%615
        if(!solar&&y>(flight?264+.00028*(x-510)**2:700-x*.31))continue
        ctx.globalAlpha=.32+.23*sin(i*31+t*.91);ctx.fillStyle='#e9f4ff'
        ctx.fillRect(x,y,1.4,1.4)
      }
      ctx.globalAlpha=1
      if(!solar) {
        if(vessel.naturalWidth){
          ctx.save()
          if(flight){
            const phase=((t+20)%57)/57
            const scale=.26+.94*Math.exp(-Math.pow((phase-.49)/.22,2))
            ctx.translate(2110-2680*phase,554-350*phase+80*sin(phase*PI))
            ctx.rotate(.59+.14*sin(.054*t))
            ctx.scale(scale,scale)
          } else {
            ctx.translate(939+71*sin(.046*t),507+30*sin(.056*t))
            ctx.rotate(.068*sin(t*.048))
          }
          ctx.drawImage(vessel,-1070,-495,W,H)
          ctx.restore()
        }
        return
      }
      for(const {id,x,y,r,tilt,spin} of bodies(t)){
        ctx.save();ctx.translate(x,y)
        if(id===-1){
          const halo=ctx.createRadialGradient(0,0,86,0,0,306)
          halo.addColorStop(0,'#ffb253');halo.addColorStop(.3,'#ff882657');halo.addColorStop(1,'#ff782000')
          ctx.fillStyle=halo;ctx.fillRect(-307,-307,614,614)
        }
        if(id===5||id===6)rings2d(ctx,r,tilt,id===5,false)
        ctx.save()
        ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.clip()
        ctx.fillStyle=id===-1?'#ffb551':'#7f8081'
        ctx.fillRect(-r,-r,r*2,r*2)
        const img=textures[id+1]
        if(img.naturalWidth){
          ctx.save();ctx.rotate(tilt)
          const ofs=((spin%1+1)%1)*4*r
          ctx.drawImage(img,-3*r-ofs,-r,r*4,r*2)
          ctx.drawImage(img,r-ofs-.42,-r,r*4+.42,r*2)
          ctx.restore()
        }
        const dx=(800-x)*.00095,dy=(540-y)*.00095
        const g=ctx.createRadialGradient(dx*r,dy*r,0,0,0,r)
        if(id===-1){
          g.addColorStop(0,'#ffecafa8');g.addColorStop(1,'#ffa33155')
        } else {
          g.addColorStop(0,'#ffefde16');g.addColorStop(.61,'#090c141a')
          g.addColorStop(1,'#02040de6')
        }
        ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2)
        if(id!==-1){
          const len=Math.hypot(800-x,540-y)||1
          const ux=(800-x)*r/len,uy=(540-y)*r/len
          const dark=ctx.createLinearGradient(ux,uy,-ux,-uy)
          dark.addColorStop(.16,'#08091300')
          dark.addColorStop(.46,'#03061633')
          dark.addColorStop(.58,'#010818cc')
          dark.addColorStop(1,'#010615f1')
          ctx.fillStyle=dark;ctx.fillRect(-r,-r,r*2,r*2)
        }
        ctx.restore()
        if(id===5||id===6)rings2d(ctx,r,tilt,id===5,true)
        ctx.restore()
      }
    }
    // A paused desktop may receive only one draw call before files decode.
    let current=0, opts={}, disposed=false
    const ready=solar?[backdrop,...textures]:[backdrop,vessel]
    Promise.allSettled(ready.map(i=>i.decode())).then(()=>{if(!disposed)paint(current,opts)})
    return {
      element:el,
      paint(t,env){current=t;opts=env;paint(t,env)},
      destroy(){disposed=true;el.remove()}
    }
  }
  function scene(host,solar,flight=false){
    const owned=[]
    let present=null, backup=null, disposed=false
    let time=0,env={},last=-1
    const el=canvas(host)
    const preview=image((solar?'solar':flight?'flyover':'earth')+'-poster.jpg')
    preview.alt=''
    preview.style.cssText=el.style.cssText
    host.appendChild(preview)
    const gl=el.getContext('webgl2',{alpha:false,depth:true,antialias:!solar,preserveDrawingBuffer:false,powerPreference:'low-power'})
    function release(){
      preview.remove()
      el.removeEventListener('webglcontextlost',fallback)
      while(owned.length)owned.pop()()
      if(gl&&!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext()
      el.remove()
    }
    function fallback(){
      if(disposed||backup)return
      present=null
      release()
      backup=failSoft(host,solar,flight)
      backup.paint(time,env)
    }
    if(!gl)fallback()
    else {
      el.addEventListener('webglcontextlost',fallback)
      el.dataset.orbitMode='loading'
      const images=maps(solar).map(image)
      Promise.all(images.map(i=>i.decode())).then(()=>{
        if(disposed||backup)return
        present=prepare(gl,solar,images,owned,flight)
        el.dataset.orbitMode='webgl2'
        present(time,env)
        preview.remove()
      }).catch(err=>{
        if(disposed||backup)return
        console.warn('[SkyShift] Using the canvas renderer.',err.message)
        fallback()
      })
    }
    return {
      draw(t,options={}){
        if(disposed)return
        time=t;env=options
        const changed=resize(backup?backup.element:el,env)
        if(t===last&&!changed)return
        last=t
        if(present)present(t,env)
        else if(backup)backup.paint(t,env)
      },
      destroy(){
        if(disposed)return
        disposed=true
        if(backup)backup.destroy()
        else release()
        present=backup=null
      }
    }
  }
  scenes.orbit=host=>scene(host,false)
  scenes.flyover=host=>scene(host,false,true)
  scenes.solar=host=>scene(host,true)
})()

