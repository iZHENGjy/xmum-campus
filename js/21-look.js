/* XMUM 校园漫游 · 画面打磨（一）：天空、调色、空气感、接触阴影、夜里的泛光照明。
   只管"怎么画"，不碰玩法、碰撞和布局。对外 window.LOOK。
   几件事都挂在 three.js 的公共着色器片段上（和 js/19-light.js 的调色一样），所以不用一个个改材质，后来加的楼也自动有：
     1. 天空：一张开局画好的云图（每个像素存"朝哪边鼓"和厚薄），太阳在哪边就亮哪边；阴雨时盖上一层云底。原来那 16 朵云模型不画了（省三角形）。
     2. 空气感：远处慢慢融进天色，朝着太阳的方向偏暖。不加变量，直接用材质里本来就有的太阳方向。
     3. 校园图 lookMap：开局从正上方把校园"压扁"画一次，一张图四个通道：
          R 接触阴影（墙脚、树下、长椅脚下）  G 路灯照到的范围  B 主楼泛光的范围  A 地面高度（÷64）
        楼搬了、路改了都不用动这里：它是照着场景当时的样子画的，泛光名单在下面 FLOOD，按楼名从 structures 里找。
     4. 流畅档只在地面和墙上查这张图（每个像素一次），其余都不开。
   别的文件想改强弱：LOOK.k 里的几个数；场景大变以后要重画：LOOK.rebake() */
'use strict';
const LOOK = window.LOOK = (() => {
  /* shared uniforms. three.js clones Colors, Vectors and Textures per material but keeps plain objects by reference: so these are plain {x,y,z,w} */
  const v4 = (x, y, z, w) => ({x:x || 0, y:y || 0, z:z || 0, w:w || 0});
  const share = t => { t.isTexture = false; return t; };
  const BOX = {x0:-615, z0:-285, w:1230, h:615};
  /* one target for good: every material holds a reference to this texture object, so a re-bake draws into it instead of making a new one */
  const mapRT = new THREE.WebGLRenderTarget(4, 2, {minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, format:THREE.RGBAFormat, generateMipmaps:false});
  const hgtRT = new THREE.WebGLRenderTarget(4, 2, {minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, format:THREE.RGBAFormat, generateMipmaps:false});   /* R: buildings, G: trees; height above the ground / 90 */
  const U = {
    lookHgt:{value:share(hgtRT.texture)}, lookNoise:{value:null}, lookTime:{value:v4()}, lookHor:{value:v4()}, lookTop:{value:v4()}, lookLit:{value:v4()},
    lookMap:{value:share(mapRT.texture)},
    lookBox:{value:v4(BOX.x0, BOX.z0, 1 / BOX.w, 1 / BOX.h)},
    lookK:{value:v4()},                         /* x: 夜里灯光的强度  y: 接触阴影的强度  z: 太阳方向的暖雾  w: 地面湿的程度 */
    lookFlood:{value:v4(1, .8, .56, 1)}, lookLamp:{value:v4(1, .74, .42, 1)}
  };
  const k = {ao:.7, lamp:.95, flood:1.05, haze:.55};

  /* tiling soft noise: high thin cloud, the lid of an overcast sky, puddles */
  const noisePic = (() => {
    const N = 128, a = new Float32Array(N * N), rr = mkRng(2202);
    for (const [f, amp] of [[4, .5], [8, .26], [16, .15], [32, .09]]){
      const g = Float32Array.from({length:f * f}, () => rr()), s = t => t * t * (3 - 2 * t);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0, p = s(u - i), q = s(v - j), G = (m, n) => g[(n % f) * f + m % f];
        a[y * N + x] += amp * ((G(i, j) * (1 - p) + G(i + 1, j) * p) * (1 - q) + (G(i, j + 1) * (1 - p) + G(i + 1, j + 1) * p) * q); }
    }
    const d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++){ d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.min(255, a[i] * 255); d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
  U.lookNoise.value = share(noisePic);
  Object.assign(THREE.ShaderLib.physical.uniforms, U);

  /* ---------- shader chunks ---------- */
  const C = THREE.ShaderChunk;
  /* world position without a varying: the view position turned back by the camera's rotation */
  C.lights_pars_begin += `
    #if defined( STANDARD ) && ( defined( TONE_MAPPING ) || defined( LOOK_GROUND ) || defined( LOOK_WALL ) )
      #define LOOK_MAP
      uniform sampler2D lookMap; uniform vec4 lookBox, lookK, lookFlood, lookLamp;
      vec3 lookWorld( vec3 vp ) { return cameraPosition - vp * mat3( viewMatrix ); }
      #ifdef LOOK_WATER
        #define LOOK_STEPS 10
        #define LOOK_GROW 1.5
      #else
        #define LOOK_STEPS 5
        #define LOOK_GROW 2.1
      #endif
      #if defined( LOOK_HARD ) || defined( LOOK_WATER )
        uniform sampler2D lookHgt, lookNoise; uniform vec4 lookTime, lookHor, lookTop, lookLit;
        /* what a level mirror at W sees along r: the sky, or the rough outline of whatever building or tree stands that way (from the height picture) */
        vec3 lookMirror( vec3 W, vec3 r ) {
          float up = max( r.y, 0.0 ), q = 1.0 - up; vec3 c = mix( lookHor.rgb, lookTop.rgb, 1.0 - q * q * sqrt( q ) );
          float t = 5.0;
          for ( int i = 0; i < LOOK_STEPS; i ++ ) {
            vec2 uv = ( W.xz + r.xz * t - lookBox.xy ) * lookBox.zw; vec4 h = texture2D( lookHgt, uv ); float y = up * t, b = h.r * 90.0, g = h.g * 90.0;
            float hb = smoothstep( y - 1.5, y + 1.5, b ) * step( 0.02, h.r ), hg = smoothstep( y - 1.5, y + 1.5, g ) * step( 0.02, h.g );
            if ( hb + hg > 0.02 ) {
              vec3 wall = vec3( 0.80, 0.77, 0.72 ) * lookLit.rgb + lookFlood.rgb * ( 0.5 * lookK.x ), leaf = vec3( 0.20, 0.29, 0.12 ) * lookLit.rgb;
              c = mix( c, mix( hg > hb ? leaf : wall, lookHor.rgb, 1.0 - exp( - t * lookLit.w ) ), max( hb, hg ) ); break;
            }
            t *= LOOK_GROW;
          }
          return c;
        }
      #endif
    #endif
`;
  C.lights_fragment_end += `
    #ifdef LOOK_MAP
      #ifdef LOOK_GROUND
      {
      #else
      if ( lookK.x > 0.01 ) {
      #endif
        vec3 lkW = lookWorld( vViewPosition ); vec4 lkM = texture2D( lookMap, ( lkW.xz - lookBox.xy ) * lookBox.zw );
        float lkH = lkW.y - lkM.a * 64.0;
        #ifdef LOOK_GROUND
          float lkA = 1.0 - lkM.r * lookK.y;
          reflectedLight.indirectDiffuse *= lkA; reflectedLight.directDiffuse *= mix( 1.0, lkA, LOOK_AO_DIRECT );
        #endif
        vec3 lkN = inverseTransformDirection( normal, viewMatrix );
        vec3 lkL = lookFlood.rgb * lkM.b * exp( - max( lkH, 0.0 ) * 0.038 ) * ( 0.6 + 0.4 * smoothstep( 0.0, 7.0, lkH ) ) * ( 0.16 + 0.84 * ( 1.0 - abs( lkN.y ) ) );
        lkL += lookLamp.rgb * lkM.g * exp( - abs( lkH - 1.2 ) * 0.33 );
        reflectedLight.indirectDiffuse += material.diffuseColor * lkL * lookK.x;
      }
    #endif`.replace('LOOK_AO_DIRECT', '( 0.35 + 0.65 * float( LOOK_FLAT ) )');
  C.lights_pars_begin += `
    #ifdef USE_SHADOWMAP
      #define LOOK_FLAT 0
    #else
      #define LOOK_FLAT 1
    #endif`;
  /* 流畅 pays for the map lookup with work nobody can see there: the highlight on rough ground and walls */
  C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(/#ifdef USE_SHEEN\s+reflectedLight\.directSpecular/, m => m.replace('#ifdef USE_SHEEN', `#if !defined( TONE_MAPPING ) && ( defined( LOOK_GROUND ) || defined( LOOK_WALL ) )
    #elif defined( USE_SHEEN )`));
  /* wet hard ground: a thin film that catches the sky, and puddles in the low spots with rings where drops land */
  C.tonemapping_fragment = `
    #if defined( LOOK_MAP ) && defined( LOOK_HARD )
      if ( lookK.w > 0.02 ) {
        vec3 lwW = lookWorld( vViewPosition ), lwV = lwW - cameraPosition; float lwD = length( lwV ); lwV /= lwD;
        vec3 lwN = inverseTransformDirection( normal, viewMatrix );
        if ( lwN.y > 0.9 ) {
          #ifdef TONE_MAPPING
            float lwn = texture2D( lookNoise, lwW.xz * 0.031 ).r * 0.55 + texture2D( lookNoise, lwW.zx * 0.083 + 0.3 ).r * 0.45;
          #else
            float lwn = texture2D( lookNoise, lwW.xz * 0.043 ).r;
          #endif
          float lwe = mix( 0.80, 0.485, lookK.w );
          float lwp = smoothstep( lwe, lwe + 0.045, lwn ) * smoothstep( 0.985, 0.997, lwN.y );
          vec2 lwr = vec2( 0.0 );
          #ifdef TONE_MAPPING
            lwr = ( texture2D( lookNoise, lwW.xz * 0.35 + lookTime.x * 0.05 ).rg - 0.5 ) * 0.05 * ( 1.0 - lwp * 0.6 );
            if ( lookTime.y > 0.02 && lwD < 28.0 ) {
              for ( int i = 0; i < 2; i ++ ) {
                vec2 g = lwW.xz * ( i == 0 ? 1.9 : 2.7 ) + float( i ) * 7.3, c = floor( g ); vec2 s = fract( sin( vec2( dot( c, vec2( 12.99, 78.23 ) ), dot( c, vec2( 39.35, 11.14 ) ) ) ) * 4375.5 );
                float t = fract( lookTime.x * 1.25 + s.x ); vec2 o = fract( g ) - 0.5 - ( s.yx - 0.5 ) * 0.5; float d = length( o ), w = ( d - t * 0.42 ) * 26.0;
                lwr += o / ( d + 0.02 ) * sin( clamp( w, - 3.14, 3.14 ) ) * ( 1.0 - t ) * 0.22 * lookTime.y * step( abs( w ), 3.14 ) * ( 1.0 - lwD / 28.0 );
              }
            }
          #endif
          #ifdef TONE_MAPPING
            vec3 lwm = normalize( vec3( lwr.x, 1.0, lwr.y ) ), lwR = reflect( lwV, lwm ); lwR.y = abs( lwR.y ); float lwf = 1.0 - max( - dot( lwV, lwm ), 0.0 );
          #else
            vec3 lwR = vec3( lwV.x, abs( lwV.y ), lwV.z ); float lwf = 1.0 - lwR.y;
          #endif
          lwf = mix( 0.05, 0.26, lwp ) + 0.62 * lwf * lwf * lwf;
          #ifdef TONE_MAPPING
            vec3 lwc = lwp > 0.01 ? lookMirror( lwW, lwR ) : mix( lookHor.rgb, lookTop.rgb, lwR.y );
            if ( lookK.x > 0.01 ) lwc += lookLamp.rgb * ( texture2D( lookMap, ( lwW.xz + lwR.xz * 1.5 - lookBox.xy ) * lookBox.zw ).g * 0.9 * lookK.x );
          #else
            vec3 lwc = mix( lookHor.rgb, lookTop.rgb, lwR.y );
          #endif
          gl_FragColor.rgb = mix( gl_FragColor.rgb * ( 1.0 - 0.42 * lwp ), lwc, lwf * ( lwp + 0.42 * ( 1.0 - lwp ) * lookK.w ) );
        }
      }
    #endif
    ` + C.tonemapping_fragment;
  /* fog: a thin haze that starts near, warm toward the sun; run through the same tone curve as the sky so the two meet at the horizon */
  C.fog_fragment = `
    #ifdef USE_FOG
      float fogFactor = smoothstep( fogNear, fogFar, fogDepth );
      vec3 lkFog = fogColor;
      #ifdef TONE_MAPPING
        fogFactor = max( fogFactor, 0.8 * ( 1.0 - exp( - fogDepth * 0.8 / fogFar ) ) );
        #if defined( STANDARD ) && NUM_DIR_LIGHTS > 0
          float lkS = max( dot( - normalize( vViewPosition ), directionalLights[ 0 ].direction ), 0.0 );
          lkFog += directionalLights[ 0 ].color * ( 0.055 * lkS * lkS * lkS * lkS );
        #endif
        lkFog = toneMapping( lkFog );
      #endif
      gl_FragColor.rgb = mix( gl_FragColor.rgb, lkFog, fogFactor );
    #endif`;

  /* ---------- the cloud picture: cumulus built from hundreds of overlapping balls, stored as surface direction + height + cover ---------- */
  const CW = XQ.touch ? 1024 : 2048, CH = CW / 8, PXR = CW / (Math.PI * 2);
  const cloudPic = (() => {
    const H = new Float32Array(CW * CH), base = new Float32Array(CW * CH), rr = mkRng(8086), u = CW / 2048;
    const ball = (cx, cy, r, by, tall) => {
      const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(CH - 1, Math.ceil(cy + r)), x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r), r2 = r * r;
      for (let y = y0; y <= y1; y++){
        const dy = y - cy; if (y < by) continue;
        for (let x = x0; x <= x1; x++){
          const dx = x - cx, d2 = dx * dx + dy * dy; if (d2 >= r2) continue;
          const i = y * CW + ((x % CW) + CW) % CW, z = Math.sqrt(r2 - d2) * Math.min(1, (y - by) / (r * .3) + .12);
          if (z > H[i]){ H[i] = z; base[i] = Math.min(1, (y - by) / tall); }
        }
      }
    };
    /* a cloud: a heap of big balls on a flat base, smaller ones budding off their upper rims, and smaller ones again */
    const cloud = (cx, by, w, h) => {
      const n = Math.max(3, Math.round(w / (h * .55)));
      for (let i = 0; i < n; i++){
        const t = n > 1 ? i / (n - 1) * 2 - 1 : 0, env = Math.pow(1 - t * t * .86, .8) * (.72 + rr() * .45), r = h * .46 * env, x = cx + t * w * .5 + (rr() - .5) * h * .3, y = by + r * .45 + rr() * h * .3 * env;
        ball(x, y, r, by, h);
        for (let k = 0; k < 7; k++){
          const a = (-.12 + 1.24 * rr()) * Math.PI, q = r * (.34 + rr() * .28), px = x + Math.cos(a) * r * .8, py = y + Math.sin(a) * r * .8; ball(px, py, q, by, h);
          for (let j = 0; j < 3; j++){ const b = (-.1 + 1.2 * rr()) * Math.PI, s = q * (.35 + rr() * .3); ball(px + Math.cos(b) * q * .85, py + Math.sin(b) * q * .85, s, by, h); }
        }
      }
    };
    /* rows: small and flat near the horizon, big ones higher up. y counts pixels above the horizon */
    for (let i = 0; i < 22; i++) cloud(rr() * CW, (6 + rr() * 16) * u, (60 + rr() * 110) * u, (11 + rr() * 11) * u);
    for (let i = 0; i < 11; i++) cloud((i + rr() * .8) / 11 * CW, (30 + rr() * 34) * u, (90 + rr() * 150) * u, (26 + rr() * 26) * u);
    for (let i = 0; i < 5; i++) cloud((i + .2 + rr() * .6) / 5 * CW, (86 + rr() * 40) * u, (170 + rr() * 190) * u, (46 + rr() * 30) * u);
    /* soften the creases, then turn the height into directions */
    let S = new Float32Array(CW * CH); const at = (x, y) => H[Math.max(0, Math.min(CH - 1, y)) * CW + ((x % CW) + CW) % CW];
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) S[y * CW + x] = (at(x, y) * 4 + (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) * 2 + at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1)) / 16;
    H.set(S); for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) S[y * CW + x] = (at(x, y) * 2 + at(x - 2, y) + at(x + 2, y) + at(x, y - 2) + at(x, y + 2)) / 6;
    const d = new Uint8Array(CW * CH * 4), sa = (x, y) => S[Math.max(0, Math.min(CH - 1, y)) * CW + ((x % CW) + CW) % CW];
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++){
      const i = y * CW + x, gx = sa(x - 1, y) - sa(x + 1, y), gy = sa(x, y - 1) - sa(x, y + 1), l = Math.hypot(gx, gy, 1.5), h = S[i], edge = Math.min(1, h / (5 * u)), top = Math.min(1, (CH - 1 - y) / (12 * u));
      d[i * 4] = 128 + gx / l * 127; d[i * 4 + 1] = 128 + gy / l * 127; d[i * 4 + 2] = base[i] * 255; d[i * 4 + 3] = edge * edge * (3 - 2 * edge) * top * 255;
    }
    const t = new THREE.DataTexture(d, CW, CH, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  })();

  /* ---------- the sky ---------- */
  Object.assign(skyU, {cPic:{value:cloudPic}, cNoise:{value:noisePic}, cCol:{value:cloudMat.color}, cK:{value:new THREE.Vector4(1, 0, 0, 0)}, cDrift:{value:0}, low:{value:0}});   /* cK: 积云, 阴天云盖, 雷雨压暗, 高空薄云 */
  sky.material.defines = {};
  sky.material.vertexShader = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  sky.material.fragmentShader = `
    uniform vec3 top, hor, sunCol, sunDir, cCol; uniform float glow, cDrift, low; uniform vec4 cK; uniform sampler2D cPic, cNoise; varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir); float h = max(d.y, 0.0), q1 = 1.0 - h, k = 1.0 - q1 * q1 * sqrt(q1);
      float s = max(dot(d, sunDir), 0.0), s2 = s * s, s4 = s2 * s2, s8 = s4 * s4, up = smoothstep(-0.06, 0.04, d.y);
      vec3 c = mix(hor, top, k);
      /* low sun: a warm band along the horizon on its side, a cooler violet one opposite */
      float band = 0.0; if (low > 0.01){ float side = dot(normalize(d.xz + 1e-5), normalize(sunDir.xz + 1e-5)) * 0.5 + 0.5; band = exp(-h * 5.0);
      c += low * band * (sunCol * side * side * side * 0.30 - vec3(0.10, 0.07, 0.0) * (1.0 - side)); }
      c += sunCol * glow * (s4 * 0.05 + low * s8 * s8 * 0.16 * band + s8 * s8 * s8 * s8 * s8 * s8 * s8 * 0.26) * up;
      float disc = smoothstep(0.99955, 0.99975, s) * step(0.5, glow);
      /* high thin cloud: streaks on a flat ceiling */
      #ifdef HQ
      if (cK.w > 0.01 && d.y > 0.03){
        vec2 q = d.xz / (d.y + 0.16); float n = texture2D(cNoise, vec2(q.x * 0.10 + cDrift * 0.6, q.y * 0.33)).r * 0.6 + texture2D(cNoise, q * vec2(0.23, 0.6) + 0.4).r * 0.4;
        c = mix(c, cCol * 0.55 + sunCol * 0.5, smoothstep(0.46, 0.80, n) * cK.w * smoothstep(0.03, 0.22, d.y));
      }
      #endif
      float cover = 0.0;
      if (cK.x > 0.01 && d.y > 0.0){
        vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + cDrift, asin(clamp(d.y, -1.0, 1.0)) * ${(PXR / CH).toFixed(5)});
        if (uv.y < 1.0){
          #ifdef GL_EXT_shader_texture_lod
            vec4 t = texture2DLodEXT(cPic, uv, 0.0);
          #else
            vec4 t = texture2D(cPic, uv);
          #endif
          #ifdef HQ
            float wz = texture2D(cNoise, uv * vec2(26.0, 3.2)).r * 0.6 + texture2D(cNoise, uv * vec2(61.0, 7.5) + 0.3).r * 0.4;      /* wispy rims */
            t.a = smoothstep(wz * 0.75, wz * 0.75 + 0.42, t.a * 1.12);
          #endif
          if (t.a > 0.004){
            vec2 n2 = (t.rg - 0.502) * 2.0; vec3 n = vec3(n2, sqrt(max(0.0, 1.0 - dot(n2, n2))));
            vec3 rt = normalize(vec3(-d.z, 0.0, d.x)), ut = cross(rt, d); if (ut.y < 0.0) ut = -ut;
            float l = dot(n, vec3(dot(sunDir, rt), dot(sunDir, ut), -dot(sunDir, d))) * 0.5 + 0.5; l = smoothstep(0.18, 0.92, l * 0.78 + n.y * 0.16 + t.b * 0.14);
            vec3 shade = mix(cCol * 0.70, mix(hor, top, 0.45 + 0.3 * low), 0.42 + 0.22 * low), lit = cCol * mix(0.80 + 0.26 * sunCol, sunCol * 1.02 + 0.06, low * 0.85);
            vec3 cl = mix(shade, lit, l) + sunCol * glow * ((1.0 - t.a * 0.75) * s8 * 0.8 + (1.0 - t.a) * s4 * 0.35 + s4 * (1.0 - t.b) * 0.06);     /* bright rims in front of the sun */
            cover = t.a * cK.x * (0.55 + 0.45 * smoothstep(0.0, 0.10, d.y)); c = mix(c, cl, cover);
          }
        }
      }
      c = mix(c, sunCol * 1.5 + 0.25, disc * (1.0 - cover) * (1.0 - cK.y));
      /* overcast: a lid of soft lumps, darker bellies, a lighter strip near the horizon */
      if (cK.y > 0.01 && d.y > -0.02){
        vec2 q = d.xz / (max(d.y, 0.0) + 0.13) * 0.11 + cDrift * 3.0; float n = texture2D(cNoise, q).r;
        #ifdef HQ
          n = n * 0.65 + texture2D(cNoise, q * 2.7 + 0.3).r * 0.35;
        #endif
        float b = smoothstep(0.30, 0.68, n); vec3 lid = mix(hor * (1.10 + 0.10 * cK.z), hor * mix(0.80, 0.52, cK.z), b);
        c = mix(c, mix(hor, lid, smoothstep(0.0, 0.16, d.y)), cK.y);
      }
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
    }`;
  sky.material.extensions = {shaderTextureLOD:true};
  sky.material.needsUpdate = true;
  XQ.onChange(() => { const hq = XQ.tier > 0; if (!!sky.material.defines.HQ !== hq){ if (hq) sky.material.defines.HQ = 1; else delete sky.material.defines.HQ; sky.material.needsUpdate = true; } });
  for (const c of clouds) c.visible = false;   /* the old cloud models; their colour and opacity still drive the new ones, so the weather code is unchanged */

  /* ---------- the campus map (see the top): one render from straight above ---------- */
  const FLOOD = [[/^A3/, 1.25, 24], [/^A[1245]$/, .75, 11], [/^LY3/, .8, 12], [/^B1/, .65, 12], [/^D6/, .6, 10], [/音乐厅|图书馆/, .95, 10], [/交流中心/, .55, 6], [/陈嘉庚像/, .9, 5], [/^南门|^东门/, .8, 7], [/研究生研究中心/, .4, 7], [/^LY\d/, .3, 6], [/^D\d/, .3, 6]];
  const st = {want:true, at:0, n:0, rt:null, ms:0, extra:[]};
  const groundish = m => !!m && m.isMeshStandardMaterial && !m.transparent && (m.polygonOffset || wetMats.some(w => w[0] === m));
  const heightTex = () => {
    const W = 308, H = 154, d = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++){ const x = BOX.x0 + (i + .5) / W * BOX.w, z = BOX.z0 + (j + .5) / H * BOX.h, y = Math.max(0, terrainY(x, z), AZ.raw(x, z)); d[(j * W + i) * 4] = Math.min(255, Math.round(y * 4)); d[(j * W + i) * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  };
  const FLAT = `uniform vec4 box; vec4 flatPos(vec3 w, float z){ return vec4((w.xz - box.xy) * box.zw * 2.0 - 1.0, z, 1.0); }\n`;
  function bake(){
    const t0 = performance.now(), W = XQ.tier ? 2048 : 1024, H = W / 2, box = {value:new THREE.Vector4(BOX.x0, BOX.z0, 1 / BOX.w, 1 / BOX.h)}, ht = {value:heightTex()};
    const mk = (w, h) => { const r = new THREE.WebGLRenderTarget(w, h, {minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, format:THREE.RGBAFormat, generateMipmaps:false}); return r; };
    /* pass 1: everything that stands on the ground. Walls are vertical and would vanish from above, so the picture is sheared a little, once each way */
    const solid = new THREE.ShaderMaterial({side:THREE.DoubleSide, uniforms:{box, ht, sh:{value:new THREE.Vector2()}},
      vertexShader:FLAT + `uniform vec2 sh; uniform sampler2D ht; varying vec3 vW; varying float vG;
        void main(){ mat4 mm = modelMatrix;
          #ifdef USE_INSTANCING
            mm = mm * instanceMatrix;
          #endif
          vec4 w = mm * vec4(position, 1.0); vG = texture2D(ht, (w.xz - box.xy) * box.zw).r * 63.75; vW = w.xyz;
          gl_Position = flatPos(vec3(w.x + sh.x * (w.y - vG - 0.6), w.y, w.z + sh.y * (w.y - vG - 0.6)), clamp((w.y - vG) / 60.0, -0.99, 0.99)); }`,
      fragmentShader:`varying vec3 vW; varying float vG;
        void main(){ float h = vW.y - vG; if (h < 0.22 || h > 9.0) discard; gl_FragColor = vec4(mix(1.0, 0.30, smoothstep(0.8, 4.5, h)), 0.0, 0.0, 1.0); }`});
    const sc = new THREE.Scene(); sc.autoUpdate = false;
    const add = (geo, mw, im, plant) => { const g = shareGeo(geo, geo.boundingSphere); const m = im ? new THREE.InstancedMesh(g, solid, im.count) : new THREE.Mesh(g, solid); if (im) m.instanceMatrix = im.matrix; m.matrixAutoUpdate = false; m.matrixWorld.copy(mw); m.frustumCulled = false; m.userData.plant = plant; sc.add(m); };
    const skip = new Set([sky, stars, moon, rainLines, NW && NW.root]); try { for (const c of cars) skip.add(c.root); for (const n of [npcBodyIm, npcLegIm, npcHeadIm, npcGearIm, npcSleeveIm, npcForeIm, npcSkirtIm, npcHairIm, npcUmbIm, catIm, catTailIm, swanIm, birdIm]) skip.add(n); for (const c of CPS) skip.add(c.g); for (const p of PICKUPS) skip.add(p.m); skip.add(destMark); } catch(e){}
    /* heights for the rough mirror: seen from straight above, tallest wins; plants in green, the rest in red */
    const hm = ch => new THREE.ShaderMaterial({side:THREE.DoubleSide, uniforms:{box, ht}, depthTest:false, depthWrite:false, blending:THREE.CustomBlending, blendEquation:THREE.MaxEquation, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor,
      vertexShader:FLAT + `uniform sampler2D ht; varying float vH;
        void main(){ mat4 mm = modelMatrix;
          #ifdef USE_INSTANCING
            mm = mm * instanceMatrix;
          #endif
          vec4 w = mm * vec4(position, 1.0); vH = w.y - texture2D(ht, (w.xz - box.xy) * box.zw).r * 63.75; gl_Position = flatPos(w.xyz, 0.0); }`,
      fragmentShader:`varying float vH; void main(){ if (vH < 1.6) discard; gl_FragColor = vec4(${ch}) * vH / 90.0; }`}), hB = hm('1.0, 0.0, 0.0, 0.0'), hP = hm('0.0, 1.0, 0.0, 0.0');
    const chunk = new Set(); for (const s of lodSets){ chunk.add(s.all); for (const c of s.chunks) chunk.add(c.im); }
    const bb = new THREE.Box3(), I = new THREE.Matrix4();
    for (const s of lodSets) if (s._vis){ const a = new THREE.InstancedBufferAttribute(s.m, 16); add(s.far || s.all.geometry, I, {count:s.count, matrix:a}, true); }
    const walk = o => {
      if (!o.visible || skip.has(o) || (o.userData && (o.userData.xp || o.userData.xpKid))) return;
      if (o.isMesh && !chunk.has(o)){
        const m = [].concat(o.material)[0], g = o.geometry;
        if (m && !m.transparent && !groundish(m) && g && g.attributes.position && g.attributes.position.count && !g.morphAttributes.position){
          if (o.isInstancedMesh){ if (o.count) add(g, o.matrixWorld, {count:o.count, matrix:o.instanceMatrix}); }
          else { if (!g.boundingBox) g.computeBoundingBox(); bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
            if (bb.max.x > BOX.x0 && bb.min.x < BOX.x0 + BOX.w && bb.max.z > BOX.z0 && bb.min.z < BOX.z0 + BOX.h && bb.min.y < 36 && bb.max.y > .25 && bb.max.x - bb.min.x < 1400) add(g, o.matrixWorld); }
        }
      }
      for (const c of o.children) walk(c);
    };
    scene.updateMatrixWorld(); walk(scene);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(), tm = renderer.toneMapping, ac = renderer.autoClear; renderer.getClearColor(cc);
    renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0, 0); renderer.autoClear = true;
    const A = mk(W, H), B = mk(W, H); const shU = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(A); solid.uniforms.sh.value.set(.42, .16); renderer.render(sc, cam); renderer.autoClear = false; solid.uniforms.sh.value.set(-.42, -.16); renderer.clearDepth(); solid.blending = THREE.CustomBlending; solid.blendEquation = THREE.MaxEquation; solid.blendSrc = solid.blendDst = THREE.OneFactor; renderer.render(sc, cam);
    solid.uniforms.sh.value.set(-.16, .42); renderer.clearDepth(); renderer.render(sc, cam); renderer.autoClear = true;
    for (const m of sc.children) m.material = m.userData.plant ? hP : hB;
    hgtRT.setSize(W / 2, H / 2); renderer.setRenderTarget(hgtRT); renderer.render(sc, cam); hB.dispose(); hP.dispose();
    /* pass 2: soften: a tight dark line where things touch the ground plus a wide faint one */
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null), q2 = new THREE.Scene(); quad.frustumCulled = false; q2.add(quad);
    const blur = new THREE.ShaderMaterial({depthTest:false, depthWrite:false, uniforms:{t:{value:null}, d:{value:new THREE.Vector2()}}, vertexShader:'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader:'uniform sampler2D t; uniform vec2 d; varying vec2 v; void main(){ vec4 c = vec4(0.0); float s = 0.0; for (int i = -6; i <= 6; i++){ float f = float(i), w = exp(-f * f / 14.0); c += texture2D(t, v + d * f) * w; s += w; } gl_FragColor = c / s; }'});
    const px = W / 1024, go = (src, dst, dx, dy) => { blur.uniforms.t.value = src.texture; blur.uniforms.d.value.set(dx / W, dy / H); quad.material = blur; renderer.setRenderTarget(dst); renderer.render(q2, cam); };
    const N1 = mk(W, H), N2 = mk(W, H);
    go(A, B, px * .42, 0); go(B, N1, 0, px * .42); go(N1, B, px * 1.1, 0); go(B, N2, 0, px * 1.1); go(N2, B, px * 2.2, 0); go(B, N2, 0, px * 2.2);
    /* pass 3: put the four channels together: contact shade, lamp pools, floodlit fronts, ground height */
    mapRT.setSize(W, H); const out = mapRT, fs = new THREE.Scene();
    const comp = new THREE.ShaderMaterial({depthTest:false, depthWrite:false, uniforms:{a:{value:N1.texture}, b:{value:N2.texture}, ht}, vertexShader:blur.vertexShader,
      fragmentShader:'uniform sampler2D a, b, ht; varying vec2 v; void main(){ vec2 e = smoothstep(vec2(0.0), vec2(0.01), v) * smoothstep(vec2(0.0), vec2(0.01), 1.0 - v); float s = min(1.0, texture2D(a, v).r * 0.95 + texture2D(b, v).r * 0.75); gl_FragColor = vec4(s * e.x * e.y, 0.0, 0.0, texture2D(ht, v).r); }'});
    const cq = new THREE.Mesh(quad.geometry, comp); cq.frustumCulled = false; cq.renderOrder = 0; fs.add(cq);
    const addB = {depthTest:false, depthWrite:false, transparent:true, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor, blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor};
    const lamps = []; for (const s of knockSets) if (s.kind === 'lamp') for (const o of s.spots) if (!o.hidden && !o.down) lamps.push([o.x + (s.spots === streetSpots ? Math.cos(o.r || 0) * 1.95 : 0), o.z - (s.spots === streetSpots ? Math.sin(o.r || 0) * 1.95 : 0), s.spots === streetSpots ? 13 : 9.5]);
    if (lamps.length){
      const g = new THREE.BufferGeometry(), p = [], c = []; for (const [x, z, r] of lamps) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]){ p.push(x + i * r, 0, z + j * r); c.push(i, j); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c, 2));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({side:THREE.DoubleSide, uniforms:{box}, vertexShader:FLAT + 'varying vec2 v; void main(){ v = uv; gl_Position = flatPos(position, 0.0); }', fragmentShader:'varying vec2 v; void main(){ float r = max(0.0, 1.0 - length(v)); gl_FragColor = vec4(0.0, r * r * (0.35 + 0.65 * r), 0.0, 0.0); }'}, addB))); m.frustumCulled = false; m.renderOrder = 1; fs.add(m);
    }
    const p = [], c = [], e = [];
    for (const s of structures){ const f = s.info && FLOOD.find(r => r[0].test(s.info.name || '')); if (!f || s.gone) continue;
      const R = s.fps.length ? s.fps : s.cols.filter(o => !o.dead).slice(0, 1).map(o => o.t ? {t:1, x:o.cx, z:o.cz, w:o.r} : {t:0, x:o.cx, z:o.cz, w:o.hx * 2, d:o.hz * 2, rot:Math.atan2(o.s, o.c)});
      for (const o of R){ const hw = (o.t === 1 ? o.w || o.r : o.w / 2) + f[2], hd = (o.t === 1 ? o.w || o.r : o.d / 2) + f[2], cs = Math.cos(o.rot || 0), sn = Math.sin(o.rot || 0);
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]){ const lx = i * hw, lz = j * hd; p.push(o.x + lx * cs + lz * sn, 0, o.z - lx * sn + lz * cs); c.push(i, j); e.push(Math.min(.9, (f[2] + 1) / hw), Math.min(.9, (f[2] + 1) / hd), f[1]); } } }
    if (p.length){
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c, 2)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 3));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({side:THREE.DoubleSide, uniforms:{box}, vertexShader:FLAT + 'attribute vec3 e; varying vec2 v; varying vec3 vE; void main(){ v = uv; vE = e; gl_Position = flatPos(position, 0.0); }', fragmentShader:'varying vec2 v; varying vec3 vE; void main(){ vec2 a = smoothstep(vec2(0.0), vE.xy, 1.0 - abs(v)); gl_FragColor = vec4(0.0, 0.0, a.x * a.y * vE.z * 0.72, 0.0); }'}, addB, {blendEquation:THREE.MaxEquation}))); m.frustumCulled = false; m.renderOrder = 2; fs.add(m);
    }
    renderer.setRenderTarget(out); renderer.render(fs, cam);
    renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.toneMapping = tm; renderer.autoClear = ac; renderer.shadowMap.needsUpdate = shU;
    for (const r of [A, B, N1, N2]) r.dispose(); ht.value.dispose(); solid.dispose(); blur.dispose(); comp.dispose();
    st.rt = out; st.ms = Math.round(performance.now() - t0); st.n++;
  }
  /* mark the materials the ground shade goes on, and the walls that get the night light on 流畅 */
  const grassy = m => { const w = wetMats.find(w => w[0] === m), c = w ? w[1] : m.color; return m.vertexColors || (c.g > c.r * 1.08 && c.g > c.b); };   /* the same rule js/18-gfx.js uses to pick the grass texture */
  const seen = new WeakSet();   /* objects, not materials: one material can sit on a kerb first and on a tower later */
  const tall = o => { const g = o.geometry; if (!g || !g.attributes || !g.attributes.position) return false; if (!g.boundingBox) g.computeBoundingBox(); const im = o.isInstancedMesh && o.instanceMatrix.array; return (g.boundingBox.max.y - g.boundingBox.min.y) * o.matrixWorld.getMaxScaleOnAxis() * (im ? Math.hypot(im[4], im[5], im[6]) : 1) > 7; };
  function mark(){
    const def = (m, n) => { if (m.defines && m.defines[n]) return; m.defines = m.defines || {}; m.defines[n] = 1; m.needsUpdate = true; };
    scene.traverse(o => { if (!o.material || seen.has(o)) return; seen.add(o); for (const m of [].concat(o.material)){ if (groundish(m)){ def(m, 'LOOK_GROUND'); if (!grassy(m) && m !== waterMat) def(m, 'LOOK_HARD'); } else if (m.isMeshStandardMaterial && !m.transparent && (m.color.r + m.color.g + m.color.b > 1.5 || tall(o))) def(m, 'LOOK_WALL'); } });
    for (const m of wallMats) def(m, 'LOOK_WALL');
  }

  /* ---------- every frame ---------- */
  let T0 = 0;
  function tick(dt, T){
    const out = XWeather.outside(), lamp = Math.min(1, bulbMat.emissiveIntensity), hole = typeof mode !== 'undefined' && mode === 'hole';
    U.lookK.value.x = out ? lamp : 0; U.lookK.value.y = k.ao * (hole ? 0 : 1); U.lookK.value.w = wx.wet;
    const nt = st.night = Math.max(0, Math.min(1, 1 - (sun.intensity * (1 - cur.moon) - .15) / .6)), fl = k.flood * (.2 + .8 * nt) * (1 - .7 * Math.min(1, hemi.intensity * (1 - cur.moon) * Math.max(wx.rain, wx.storm, wx.cloud) * 1.6)); U.lookFlood.value.x = fl; U.lookFlood.value.y = fl * .76; U.lookFlood.value.z = fl * .47;   /* at dusk the sun still does the work: the floodlights only fade in */
    U.lookLamp.value.x = k.lamp; U.lookLamp.value.y = k.lamp * .74; U.lookLamp.value.z = k.lamp * .42;
    const c3 = (u, c, k3) => { u.value.x = c.r * k3; u.value.y = c.g * k3; u.value.z = c.b * k3; };
    U.lookTime.value.x = REDUCED ? 0 : T % 1000; U.lookTime.value.y = REDUCED ? 0 : wx.rain; c3(U.lookHor, skyU.hor.value, 1); c3(U.lookTop, skyU.top.value, 1);
    const li = U.lookLit.value; li.x = hemi.color.r * hemi.intensity + sun.color.r * sun.intensity * .3; li.y = hemi.color.g * hemi.intensity + sun.color.g * sun.intensity * .3; li.z = hemi.color.b * hemi.intensity + sun.color.b * sun.intensity * .3; li.w = 1.2 / scene.fog.far;
    const oc = Math.max(wx.cloud, wx.storm, wx.rain * .7), sy = cur.d.y;
    skyU.low.value = Math.max(0, Math.min(1, (.62 - sy) / .4)) * Math.min(1, sun.intensity) * (1 - oc) * (cur.moon > .3 ? 0 : 1);
    skyU.cK.value.set(cloudMat.opacity * (1 - oc) * (1 - wx.haze * .8), out ? oc : 0, Math.max(wx.storm, wx.rain * .4), (1 - oc) * (1 - wx.haze) * Math.min(1, cur.cloud) * .5);
    if (dt > 0 && !REDUCED) skyU.cDrift.value = (skyU.cDrift.value + dt * .00035) % 1;
    /* the picture from above: once everything is in place, again when the graphics context came back */
    if (st.want && ++st.at > 4 && window.XPerf && typeof gateCleared !== 'undefined' && gateCleared && !hole){ st.want = false; mark(); try { bake(); } catch(e){ console.error(e); } }
    if (++T0 % 300 === 0) mark();
  }
  /* the soft glow (高清) is for lamps after dark: under a bright sunset sky the same amount washes the picture out */
  { const base = gfxPost.bloom; gfxPost.bloom = k2 => base(k2 * (.35 + .65 * (st.night || 0))); }
  canvas.addEventListener('webglcontextrestored', () => { st.want = true; st.at = 0; });
  let tier0 = XQ.tier > 0; XQ.onChange(() => { if ((XQ.tier > 0) !== tier0){ tier0 = XQ.tier > 0; st.want = true; } });
  return {U, k, st, tick, bake, rebake(){ st.want = true; }, BOX, share, v4, noisePic, cloudPic, mark};
})();
{ const base = gfxRender; gfxRender = function(dt, T){ LOOK.tick(dt, T); base(dt, T); }; }
