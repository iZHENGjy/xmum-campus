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
  const sftRT = new THREE.WebGLRenderTarget(4, 2, {minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, format:THREE.RGBAFormat, generateMipmaps:false});   /* the same heights blurred over a few metres, for puddles; B, A: how much of the blur was building, tree */
  const U = {
    lookHgtS:{value:share(sftRT.texture)}, lookHgt:{value:share(hgtRT.texture)}, lookNoise:{value:null}, lookTime:{value:v4()}, lookHor:{value:v4()}, lookTop:{value:v4()}, lookLit:{value:v4()}, lookCloud:{value:null}, lookLeaf:{value:null}, lookFogC:{value:v4()}, lookWind:{value:v4()}, lookCld:{value:v4()},
    lookMap:{value:share(mapRT.texture)},
    lookBox:{value:v4(BOX.x0, BOX.z0, 1 / BOX.w, 1 / BOX.h)},
    lookK:{value:v4()},                         /* x: 夜里灯光的强度  y: 接触阴影的强度  z: 太阳方向的暖雾  w: 地面湿的程度 */
    lookFlood:{value:v4(1, .8, .56, .8)}, lookLamp:{value:v4(1, .74, .42, 1)}
  };
  const k = {ao:.42, lamp:.95, flood:1.05, haze:.55};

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
  /* where the dorms stand (red brick up to about 18 m, painted above, hardly any floodlight): what a puddle there mirrors is brick, not the white walls of the A row. Boxes round the LY towers and round the D blocks, without the two canteens */
  const DORMS = (() => {
    const box = re => { const b = [1e9, 1e9, -1e9, -1e9]; for (const s of structures) if (re.test((s.info && s.info.name) || '')) for (const f of s.fps){ const r = Math.max(f.w || 0, f.d || 0) / 2 + 3; b[0] = Math.min(b[0], f.x - r); b[1] = Math.min(b[1], f.z - r); b[2] = Math.max(b[2], f.x + r); b[3] = Math.max(b[3], f.z + r); } return b; };
    const g = v => v.toFixed(1), inB = b => b[0] > 1e8 ? '0.0' : `step( abs( p.x - ${g((b[0] + b[2]) / 2)} ), ${g((b[2] - b[0]) / 2)} ) * step( abs( p.y - ${g((b[1] + b[3]) / 2)} ), ${g((b[3] - b[1]) / 2)} )`;
    return `float lookDorm( vec2 p ) { return max( ${inB(box(/^LY[^3]/))}, ${inB(box(/^D[1-5]/))} ) * ( 1.0 - max( ${inB(box(/^LY3/))}, ${inB(box(/^D6/))} ) ); }
        /* brick with the white band of every storey, lighter paint above; after dark some of the windows are lit */
        vec3 lookBrick( float y ) {
          float hi = smoothstep( 16.0, 21.0, y ), k = abs( fract( y / 3.0 ) - 0.5 );
          return mix( mix( vec3( 0.43, 0.23, 0.18 ), vec3( 0.55, 0.46, 0.41 ), smoothstep( 0.15, 0.50, k ) ), vec3( 0.60, 0.58, 0.55 ), hi ) * lookLit.rgb + vec3( 0.26, 0.20, 0.10 ) * ( lookK.x * ( 1.0 - lookLit.g * 0.7 ) * ( 1.0 - smoothstep( 0.10, 0.30, k ) ) );
        }`;
  })();
  /* world position without a varying: the view position turned back by the camera's rotation */
  C.lights_pars_begin += `
    #if defined( STANDARD ) && ( defined( TONE_MAPPING ) || defined( LOOK_GROUND ) || defined( LOOK_WALL ) )
      #define LOOK_MAP
      uniform sampler2D lookMap; uniform vec4 lookBox, lookK, lookFlood, lookLamp;
      vec3 lookWorld( vec3 vp ) { return cameraPosition - vp * mat3( viewMatrix ); }
      #ifdef LOOK_WATER
        #if LOOK_WATER == 2
          #define LOOK_STEPS 15
          #define LOOK_GROW 1.29
        #else
          #define LOOK_STEPS 9
          #define LOOK_GROW 1.55
        #endif
      #else
        #define LOOK_STEPS 5
        #define LOOK_GROW 2.1
      #endif
      #ifdef LOOK_LEAF
        uniform sampler2D lookLeaf;
      #endif
      #if defined( LOOK_HARD ) || defined( LOOK_WATER )
        uniform sampler2D lookHgt, lookHgtS, lookNoise; uniform vec4 lookTime, lookHor, lookTop, lookLit;
        ${DORMS}
        /* what a level mirror at W sees along r: the sky, or the rough outline of whatever building or tree stands that way (from the height picture) */
        vec3 lookMirror( vec3 W, vec3 r ) {
          float up = max( r.y, 0.0 ), q = 1.0 - up; vec3 c = mix( lookHor.rgb, lookTop.rgb, 1.0 - q * q * sqrt( q ) );
          float t = 5.0;
          #ifdef LOOK_HARD   /* a puddle is a shallow, stirred mirror: soft shapes, one in front of the other, no outlines */
            vec3 s = vec3( 0.0 ), wall0 = vec3( 0.92, 0.89, 0.84 ) * lookLit.rgb + lookFlood.rgb * ( 0.5 * lookK.x ), leaf = vec3( 0.20, 0.29, 0.12 ) * lookLit.rgb; float a = 1.0;
            for ( int i = 0; i < LOOK_STEPS; i ++ ) {
              vec3 wall = mix( wall0, lookBrick( up * t ), lookDorm( W.xz + r.xz * t ) );
              vec4 h = texture2D( lookHgtS, ( W.xz + r.xz * t - lookBox.xy ) * lookBox.zw ); vec2 e = up * t - h.rg * 90.0 / max( h.ba, vec2( 0.03 ) ), m = ( 1.0 - smoothstep( - 1.8, 1.8, e ) ) * smoothstep( 0.2, 0.8, h.ba );
              float o = 1.0 - ( 1.0 - m.x ) * ( 1.0 - m.y ); s += mix( mix( wall, leaf, m.y / ( m.x + m.y + 0.001 ) ), lookHor.rgb, 1.0 - exp( - t * lookLit.w ) ) * ( a * o ); a *= 1.0 - o;
              if ( a < 0.04 ) break;
              t *= LOOK_GROW;
            }
            return s + c * a;
          #else
          for ( int i = 0; i < LOOK_STEPS; i ++ ) {
            vec2 uv = ( W.xz + r.xz * t - lookBox.xy ) * lookBox.zw; vec4 h = texture2D( lookHgt, uv ); float y = up * t, b = h.r * 90.0, g = h.g * 90.0;
            float hb = smoothstep( y - 1.5, y + 1.5, b ) * step( 0.02, h.r ), hg = smoothstep( y - 1.5, y + 1.5, g ) * step( 0.02, h.g );
            if ( hb + hg > 0.02 ) {
              vec3 wall = vec3( 0.92, 0.89, 0.84 ) * lookLit.rgb + lookFlood.rgb * ( 0.5 * lookK.x ), leaf = vec3( 0.20, 0.29, 0.12 ) * lookLit.rgb;
              c = mix( c, mix( hg > hb ? leaf : wall, lookHor.rgb, 1.0 - exp( - t * lookLit.w ) ), max( hb, hg ) ); break;
            }
            t *= LOOK_GROW;
          }
          return c;
          #endif
        }
        /* rings where raindrops land: how far the surface leans at xz, d metres from the camera */
        vec2 lookRings( vec2 xz, float d ) {
          vec2 r = vec2( 0.0 ); if ( lookTime.y < 0.02 || d > 28.0 ) return r;
          for ( int i = 0; i < 2; i ++ ) {
            vec2 g = xz * ( i == 0 ? 1.9 : 2.7 ) + float( i ) * 7.3, c = floor( g ); vec2 s = fract( sin( vec2( dot( c, vec2( 12.99, 78.23 ) ), dot( c, vec2( 39.35, 11.14 ) ) ) ) * 4375.5 );
            float t = fract( lookTime.x * 1.25 + s.x ); vec2 o = fract( g ) - 0.5 - ( s.yx - 0.5 ) * 0.5; float l = length( o ), w = ( l - t * 0.42 ) * 26.0;
            r += o / ( l + 0.02 ) * sin( clamp( w, - 3.14, 3.14 ) ) * ( 1.0 - t ) * 0.22 * lookTime.y * step( abs( w ), 3.14 ) * ( 1.0 - d / 28.0 );
          }
          return r;
        }
      #elif defined( LOOK_GLASS ) || defined( LOOK_WALL ) || defined( LOOK_ROOF )
        uniform sampler2D lookNoise; uniform vec4 lookTime, lookHor, lookTop, lookLit;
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
    #endif
    #if defined( LOOK_LEAF ) && NUM_DIR_LIGHTS > 0
    {
      /* soft wrap light, and a yellow-green glow when the sun is behind the leaves */
      vec3 lfL = directionalLights[ 0 ].direction; float lfw = dot( normal, lfL ) * 0.5 + 0.5, lfb = max( - dot( normalize( vViewPosition ), lfL ), 0.0 );
      reflectedLight.indirectDiffuse += material.diffuseColor * directionalLights[ 0 ].color * ( vec3( 0.17, 0.18, 0.10 ) * lfw * lfw + vec3( 0.30, 0.34, 0.08 ) * lfb * lfb * lfb );
      /* seen from below a crown is lit through, never black */
      float lfu = max( - inverseTransformDirection( normal, viewMatrix ).y, 0.0 ); reflectedLight.indirectDiffuse += material.diffuseColor * ( directionalLights[ 0 ].color * vec3( 0.34, 0.40, 0.14 ) + ambientLightColor + 0.10 ) * lfu;
    }
    #endif`.replace('LOOK_AO_DIRECT', '( 0.35 + 0.65 * float( LOOK_FLAT ) )');
  C.lights_pars_begin += `
    #ifdef USE_SHADOWMAP
      #define LOOK_FLAT 0
    #else
      #define LOOK_FLAT 1
    #endif`;
  /* foliage that js/18-gfx.js does not sway already */
  C.fog_pars_vertex += '\n#ifdef LOOK_SWAY\n uniform vec4 lookWind;\n#endif\n';
  C.begin_vertex += `
    #ifdef LOOK_SWAY
    {
      #ifdef USE_INSTANCING
        float lyp = instanceMatrix[ 3 ].x * 0.37 + instanceMatrix[ 3 ].z * 0.23;
      #else
        float lyp = position.x * 0.37 + position.z * 0.23;
      #endif
      float lya = lookWind.y * ( LOOK_SWAY == 2 ? max( transformed.y - 3.2, 0.0 ) : clamp( transformed.y - 0.2, 0.0, 2.0 ) * 0.5 );
      transformed.x += ( sin( lookWind.x * 1.3 + lyp + transformed.y * 0.4 ) + 0.4 * sin( lookWind.x * 3.7 + lyp * 2.0 + transformed.z * 1.7 ) ) * lya;
      transformed.z += cos( lookWind.x * 1.07 + lyp * 1.3 + transformed.x * 0.3 ) * lya * 0.7;
    }
    #endif`;
  /* 流畅 pays for the map lookup with work nobody can see there: the highlight on rough ground and walls */
  C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(/#ifdef USE_SHEEN\s+reflectedLight\.directSpecular/, m => m.replace('#ifdef USE_SHEEN', `#if !defined( TONE_MAPPING ) && ( defined( LOOK_GROUND ) || defined( LOOK_WALL ) || defined( LOOK_LEAF ) || defined( LOOK_ROOF ) )
    #elif defined( USE_SHEEN )`));
  /* old plaster and old tiles (标准 / 高清): runs of rain down the walls, darker courses and odd tiles on the roofs */
  C.lights_physical_fragment = `
    #if defined( LOOK_MAP ) && defined( TONE_MAPPING ) && defined( LOOK_LEAF )
    {
      /* leaves (js/21-look-plants.js): a leafy picture laid on by world position tilts the surface and shades it, and eats a ragged edge into the outline.
         LOOK_LEAF 1: the whole thing is foliage; 2: only its green parts (trunk and leaves in one model); 3: clipped hedges, flat sides, so no ragged edge */
      #if LOOK_LEAF == 2
        float lfk = smoothstep( 0.0, 0.05, diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) );
      #else
        float lfk = 1.0;
      #endif
      vec3 lfW = lookWorld( vViewPosition ), lfN = inverseTransformDirection( geometryNormal, viewMatrix ), lfa = abs( lfN ); float lfd = length( vViewPosition ), lff = lfk * exp( - lfd * 0.012 );
      bool lfy = lfa.y > 0.62, lfx = lfa.x > lfa.z; vec4 lft = texture2D( lookLeaf, ( lfy ? lfW.xz : lfx ? lfW.zy : lfW.xy ) * LOOK_LEAF_S ); vec2 lfr = lft.rg * 2.0 - 1.0;
      #ifdef LOOK_RAG   /* 高清 only: discard costs nearly all of what the foliage costs */
        if ( dot( geometryNormal, vViewPosition ) < lfd * 0.36 * ( 1.0 - lft.a ) * lfk ) discard;
      #endif
      normal = normalize( normal + ( viewMatrix * vec4( lfy ? vec3( lfr.x, 0.0, lfr.y ) : lfx ? vec3( 0.0, lfr.y, lfr.x ) : vec3( lfr.x, lfr.y, 0.0 ), 0.0 ) ).xyz * ( 0.75 * lff ) );
      diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.50, 0.60, 0.60 ), vec3( 1.30, 1.27, 1.04 ), lft.b ), 0.35 * lfk + 0.65 * lff );
    }
    #elif defined( LOOK_MAP ) && defined( TONE_MAPPING ) && ! defined( LOOK_SWAY ) && ( defined( LOOK_WALL ) || defined( LOOK_ROOF ) )
    {
      vec3 laW = lookWorld( vViewPosition ), laN = inverseTransformDirection( geometryNormal, viewMatrix );
      #ifdef LOOK_ROOF
        #ifdef LOOK_FINE
          float lan = texture2D( lookNoise, laW.xz * 0.013 ).r * 0.5 + texture2D( lookNoise, laW.xz * 0.057 + 0.4 ).r * 0.5;
        #else
          float lan = texture2D( lookNoise, laW.xz * 0.021 ).r;
        #endif
        float laf = exp( - length( vViewPosition ) * 0.011 );
        diffuseColor.rgb *= mix( vec3( 0.74, 0.76, 0.74 ), vec3( 1.10, 1.04, 0.98 ), smoothstep( 0.32, 0.68, lan ) );
        #ifdef USE_MAP
          vec2 lac = floor( vUv * 2.0 ); float lah = fract( sin( dot( lac, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
          diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.80, 0.76, 0.76 ), vec3( 1.16, 1.12, 1.04 ), lah ), laf );
        #endif
      #else
      if ( lookK.z > 0.5 && abs( laN.y ) < 0.5 && length( vViewPosition ) < 140.0 ) {
        float lau = dot( laW.xz, normalize( vec2( - laN.z, laN.x ) ) );
        float las = texture2D( lookNoise, vec2( lau * 0.093, laW.y * 0.0055 ) ).r * 0.55 + texture2D( lookNoise, vec2( lau * 0.31 + 0.2, laW.y * 0.013 ) ).r * 0.45;
        float lab = smoothstep( 2.2, 5.0, laW.y - texture2D( lookMap, ( laW.xz - lookBox.xy ) * lookBox.zw ).a * 64.0 );   /* well above the ground only: steps, kerbs and planters are walls too, a few inches each */
        diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.80, 0.79, 0.77 ), smoothstep( 0.50, 0.74, las ) * 0.8 * lab * smoothstep( 140.0, 90.0, length( vViewPosition ) ) );
      }
      #endif
    }
    #endif
    ` + C.lights_physical_fragment;
  /* window glass: catches the sky, and the dark line of trees low down. Painted glass in a facade picture is told apart by its colour (blue and not light) */
  C.tonemapping_fragment = `
    #if defined( LOOK_MAP ) && defined( LOOK_GLASS ) && defined( TONE_MAPPING )
    {
      #if LOOK_GLASS == 2
        float lgk = 1.0;
      #else
        float lgk = smoothstep( 1.12, 1.36, diffuseColor.b / ( diffuseColor.r + 0.01 ) ) * ( 1.0 - smoothstep( 0.45, 0.66, diffuseColor.r ) );
      #endif
      lgk *= 1.0 - min( 1.0, dot( totalEmissiveRadiance, vec3( 0.9 ) ) );
      if ( lgk > 0.02 ) {
        vec3 lgW = lookWorld( vViewPosition ), lgV = normalize( lgW - cameraPosition ), lgN = inverseTransformDirection( geometryNormal, viewMatrix );
        #ifdef USE_MAP
          vec2 lgc = floor( vUv * 8.0 ); lgN = normalize( lgN + ( fract( sin( vec3( dot( lgc, vec2( 12.99, 78.23 ) ), dot( lgc, vec2( 39.35, 11.14 ) ), dot( lgc, vec2( 73.16, 52.24 ) ) ) ) * 4375.5 ) - 0.5 ) * 0.07 );   /* no two panes hang quite alike */
        #endif
        vec3 lgR = reflect( lgV, lgN ); float lgu = max( lgR.y, 0.0 ), lgq = 1.0 - lgu;
        vec3 lgc3 = mix( lookHor.rgb, lookTop.rgb, 1.0 - lgq * lgq * sqrt( lgq ) );
        lgc3 = mix( lgc3, lookHor.rgb * 1.12 + 0.04, 0.6 * smoothstep( 0.46, 0.70, texture2D( lookNoise, lgR.xz / ( lgu + 0.35 ) * 0.16 + lgW.xz * 0.0012 ).r ) );
        #ifdef LOOK_FINE
          float lgt = 0.05 + 0.09 * texture2D( lookNoise, vec2( atan( lgR.z, lgR.x ) * 1.6, 0.2 ) ).r;
        #else
          float lgt = 0.095;
        #endif
        lgc3 = mix( mix( vec3( 0.20, 0.26, 0.13 ) * lookLit.rgb, lookHor.rgb, 0.25 ), lgc3, smoothstep( lgt - 0.02, lgt + 0.02, lgR.y ) );
        float lgf = 1.0 - abs( dot( lgV, lgN ) ); lgf = 0.30 + 0.62 * lgf * lgf * lgf;
        gl_FragColor.rgb = mix( gl_FragColor.rgb, lgc3, lgk * lgf );
      }
    }
    #endif
    ` + C.tonemapping_fragment;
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
            #ifdef LOOK_FINE
              lwr += lookRings( lwW.xz, lwD );
            #endif
          #endif
          #ifdef TONE_MAPPING
            vec3 lwm = normalize( vec3( lwr.x, 1.0, lwr.y ) ), lwR = reflect( lwV, lwm ); lwR.y = abs( lwR.y ); float lwf = 1.0 - max( - dot( lwV, lwm ), 0.0 );
          #else
            vec3 lwR = vec3( lwV.x, abs( lwV.y ), lwV.z ); float lwf = 1.0 - lwR.y;
          #endif
          lwf = mix( 0.05, 0.30, lwp ) + 0.62 * lwf * lwf * lwf;
          float lwo = 0.42;
          #ifdef TONE_MAPPING
            vec3 lwc = lwp > 0.01 ? lookMirror( lwW, lwR ) : mix( lookHor.rgb, lookTop.rgb, lwR.y );
            if ( lookK.x > 0.01 ) {
              /* under a lamp the pool, the streak and the glow of 高清 still come on top of this, so what the puddle mirrors is held down there, and the lamp shows as what it is: a warm spot where the mirrored ray passes the lantern, 6.5 m up */
              float lwl = texture2D( lookMap, ( lwW.xz + lwR.xz * 1.5 - lookBox.xy ) * lookBox.zw ).g * lookK.x, lwi = texture2D( lookMap, ( lwW.xz + lwR.xz * min( 6.5 / max( lwR.y, 0.02 ), 60.0 ) - lookBox.xy ) * lookBox.zw ).g; lwi *= lwi;
              #ifdef LOOK_FINE
                const vec3 lwq = vec3( 0.36, 0.22, 0.50 );   /* 高清 has the glow to add */
              #else
                const vec3 lwq = vec3( 0.46, 0.24, 0.95 );
              #endif
              float lwb = max( lwc.r, max( lwc.g, lwc.b ) ), lwu = max( lwb - 0.30, 0.0 );
              lwc = lwc * mix( 1.0, ( lwb - lwu + lwq.x * ( 1.0 - exp( - lwu / lwq.x ) ) ) / max( lwb, 0.001 ), min( lwl * 2.0, 1.0 ) ) + lookLamp.rgb * ( lwl * ( lwq.y + lwq.z * lwl ) + 1.3 * lwi * lwi * lookK.x );
              lwo += 0.24 * min( lwl * 2.0, 1.0 );
            }
          #else
            vec3 lwc = mix( lookHor.rgb, lookTop.rgb, lwR.y );
          #endif
          gl_FragColor.rgb = mix( gl_FragColor.rgb * ( 1.0 - lwo * lwp ), lwc, lwf * ( lwp + 0.42 * ( 1.0 - lwp ) * lookK.w ) );
        }
      }
    #endif
    ` + C.tonemapping_fragment;
  /* cheaper sun shadows, to pay for the rest: no lookups on faces turned away from the sun (no sunlight there to take away), and 9 taps instead of 17 for the soft edge on 标准 */
  C.lights_fragment_begin = C.lights_fragment_begin.replace('directLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap', 'if ( dot( geometry.normal, directLight.direction ) > 0.0 ) directLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap');
  { const s = C.shadowmap_pars_fragment, a = s.indexOf('vec2 texelSize', s.indexOf('defined( SHADOWMAP_TYPE_PCF )')), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
    /* 3 x 3 texels, the outer ones weighted by where the pixel sits in its texel: the edge runs smoothly instead of in little squares */
    const t = (x, y) => `texture2DCompare( shadowMap, sb + vec2( ${x}.0, ${y}.0 ) * st, shadowCoord.z )`, row = y => `( ${t(-1, y)} * ( 1.0 - sf.x ) + ${t(0, y)} + ${t(1, y)} * sf.x )`;
    C.shadowmap_pars_fragment = s.slice(0, a) + `vec2 st = 1.0 / shadowMapSize, sf = fract( shadowCoord.xy * shadowMapSize ), sb = ( floor( shadowCoord.xy * shadowMapSize ) + 0.5 ) * st;
      shadow = 0.25 * ( ${row(-1)} * ( 1.0 - sf.y ) + ${row(0)} + ${row(1)} * sf.y );
    ` + s.slice(b); }
  /* fog: a thin haze that starts near, warm toward the sun; run through the same tone curve as the sky so the two meet at the horizon */
  C.fog_fragment = `
    #ifdef USE_FOG
      float fogFactor = smoothstep( fogNear, fogFar, fogDepth );
      #ifdef TONE_MAPPING
        #ifdef LOOK_MAP
          fogFactor = max( fogFactor, lookFlood.w * ( 1.0 - exp( - fogDepth * 0.8 / fogFar ) ) );
        #else
          fogFactor = max( fogFactor, 0.8 * ( 1.0 - exp( - fogDepth * 0.8 / fogFar ) ) );
        #endif
      #endif
      #ifdef LOOK_ADD   /* light added on top (lamp pools, beacons, light columns): mist swallows it. Mixing in the fog colour would ADD fog, which is how they used to glow white through a storm */
        gl_FragColor.rgb *= 1.0 - fogFactor * LOOK_ADD;
      #else
        #ifdef STANDARD
          /* the fog takes the colour the sky has in that direction: under a storm lid it gets darker higher up, so a tower sinks into the cloud behind it instead of standing there as a pale slab */
          vec3 lkV = normalize( vViewPosition ); vec3 lkFog = lookFogC.rgb * ( 1.0 - lookFogC.w * smoothstep( 0.02, 0.30, - dot( lkV, viewMatrix[ 1 ].xyz ) ) );
          #if defined( TONE_MAPPING ) && NUM_DIR_LIGHTS > 0
            float lkS = max( - dot( lkV, directionalLights[ 0 ].direction ), 0.0 ); lkS *= lkS;
            lkFog += directionalLights[ 0 ].color * ( 0.05 * lkS * lkS );
          #endif
        #else
          vec3 lkFog = toneMapping( fogColor );
        #endif
        gl_FragColor.rgb = mix( gl_FragColor.rgb, lkFog, fogFactor );
      #endif
    #endif`;
  C.fog_pars_fragment += '\n#if defined( USE_FOG ) && defined( STANDARD )\n uniform vec4 lookFogC;\n#endif\n#ifndef TONE_MAPPING\n vec3 toneMapping( vec3 c ) { return c; }\n#endif\n';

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
  sky.material.defines = {HQ:0}; U.lookCloud.value = share(cloudPic);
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
      #if HQ > 1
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
          #if HQ == 2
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
        #if HQ > 1
          n = n * 0.65 + texture2D(cNoise, q * 2.7 + 0.3).r * 0.35;
        #endif
        float b = smoothstep(0.30, 0.68, n); vec3 lid = mix(hor * (1.10 + 0.10 * cK.z), hor * mix(0.80, 0.52, cK.z), b);
        c = mix(c, mix(hor, lid, smoothstep(0.02, 0.30, d.y)), cK.y);
      }
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
    }`;
  sky.material.extensions = {shaderTextureLOD:true};
  sky.material.needsUpdate = true;
  XQ.onChange(() => { const hq = XQ.tier; if (sky.material.defines.HQ !== hq){ sky.material.defines.HQ = hq; sky.material.needsUpdate = true; } });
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
    /* the lake, softened: 1 out in the middle, 0.5 along the shore; goes into the blue channel of the height picture */
    { const p = [], ls = new THREE.Scene(); for (const L of lakes) for (const t of THREE.ShapeUtils.triangulateShape(L.map(q => new THREE.Vector2(q[0], q[1])), [])) for (const i of t) p.push(L[i][0], 0, L[i][1]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({side:THREE.DoubleSide, depthTest:false, depthWrite:false, uniforms:{box}, vertexShader:FLAT + 'void main(){ gl_Position = flatPos(position, 0.0); }', fragmentShader:'void main(){ gl_FragColor = vec4(1.0); }'})); m.frustumCulled = false; ls.add(m);
      const L1 = mk(W, H); renderer.setRenderTarget(A); renderer.render(ls, cam); go(A, B, px * .5, 0); go(B, L1, 0, px * .5); go(L1, B, px * 1.1, 0); go(B, L1, 0, px * 1.1);
      quad.material = new THREE.ShaderMaterial({depthTest:false, depthWrite:false, transparent:true, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor, uniforms:{t:{value:L1.texture}}, vertexShader:blur.vertexShader, fragmentShader:'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = vec4(0.0, 0.0, texture2D(t, v).r, 0.0); }'});
      renderer.autoClear = false; renderer.setRenderTarget(hgtRT); renderer.render(q2, cam); renderer.autoClear = true; quad.material.dispose(); m.material.dispose(); g.dispose(); L1.dispose(); }
    /* the heights once more for puddles, blurred about 2 m each way together with the outlines (height = R / B, G / A) */
    { const w = W / 2, h = H / 2, a = mk(w, h), b = mk(w, h), pk = new THREE.ShaderMaterial({depthTest:false, depthWrite:false, uniforms:{t:{value:hgtRT.texture}}, vertexShader:blur.vertexShader, fragmentShader:'uniform sampler2D t; varying vec2 v; void main(){ vec2 c = texture2D(t, v).rg; gl_FragColor = vec4(c, step(vec2(0.02), c)); }'});
      sftRT.setSize(w, h); quad.material = pk; renderer.setRenderTarget(a); renderer.render(q2, cam); const m = .7 / BOX.w * W; go(a, b, m, 0); go(b, sftRT, 0, m); a.dispose(); b.dispose(); pk.dispose(); }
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
  const GLASS = new Set([millGlassMat, LY3_GLASS, glassRoofMat]);   /* models of glass, whole material */
  const seen = new WeakSet();   /* objects, not materials: one material can sit on a kerb first and on a tower later */
  const tall = o => { const g = o.geometry; if (!g || !g.attributes || !g.attributes.position) return false; if (!g.boundingBox) g.computeBoundingBox(); const im = o.isInstancedMesh && o.instanceMatrix.array; return (g.boundingBox.max.y - g.boundingBox.min.y) * o.matrixWorld.getMaxScaleOnAxis() * (im ? Math.hypot(im[4], im[5], im[6]) : 1) > 7; };
  /* rain streaks are for buildings: never on cars, people or whatever turns up later in the game (they would slide over a moving white body) */
  const house = o => { if (st.marks > 4 || o.isSkinnedMesh || o.isInstancedMesh || !o.geometry.attributes.position) return false; for (let p = o; p; p = p.parent) if (p.userData.xpDyn) return false; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 7; };
  const fine = new Set();   /* 高清 only (LOOK_FINE): drop rings in puddles, the second layer of noise on tiles and glass */
  XQ.onChange(() => { for (const m of fine) if (!!m.defines.LOOK_FINE !== XQ.tier > 1){ if (XQ.tier > 1) m.defines.LOOK_FINE = 1; else delete m.defines.LOOK_FINE; m.needsUpdate = true; } });
  function mark(){
    st.marks = (st.marks || 0) + 1;
    const def = (m, n, v) => { if (m.defines && m.defines[n]) return; m.defines = m.defines || {}; m.defines[n] = v || 1; m.needsUpdate = true; if (n === 'LOOK_HARD' || n === 'LOOK_ROOF' || n === 'LOOK_GLASS'){ fine.add(m); if (XQ.tier > 1) m.defines.LOOK_FINE = 1; } };
    scene.traverse(o => { if (!o.material || seen.has(o)) return; seen.add(o); for (const m of [].concat(o.material)){ if (groundish(m)){ def(m, 'LOOK_GROUND'); if (!grassy(m) && m !== waterMat) def(m, 'LOOK_HARD'); } else if (m.isMeshStandardMaterial && !m.transparent){ if (m.map === tileTex) def(m, 'LOOK_ROOF'); if (GLASS.has(m)) def(m, 'LOOK_GLASS', 2); if (tall(o) || (m.color.r + m.color.g + m.color.b > 1.5 && house(o))){ def(m, 'LOOK_WALL'); if (m.map && m.map !== tileTex) def(m, 'LOOK_GLASS'); } } } });
    for (const m of wallMats){ def(m, 'LOOK_WALL'); def(m, 'LOOK_GLASS'); }
    /* added light fades with the fog. Light columns show the way, so they keep a third of their strength */
    const soak = (m, v) => { if (!m || (m.defines && m.defines.LOOK_ADD)) return; m.fog = true; def(m, 'LOOK_ADD', v); };
    for (const m of [glowMat, beamMat, washMat, XLight.streakMat, gfxAvi.red.m.material, gfxAvi.blue.m.material]) soak(m, '1.0');
    /* a lamp's pool and its streak on wet ground fill up what is left to white instead of adding past it, so a bright puddle under a lamp never burns out */
    for (const m of [glowMat, XLight.streakMat]) if (m.blending === THREE.AdditiveBlending){ m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneMinusDstColorFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.premultipliedAlpha = true; m.needsUpdate = true; }
    scene.traverse(o => { const m = o.material; if (m && !Array.isArray(m) && m.isMeshBasicMaterial && m.fog && m.blending === THREE.AdditiveBlending) soak(m, m.customProgramCacheKey() === 'glowNear' ? '0.65' : '1.0'); });
  }
  /* the tone curve of js/19-light.js, worked out here once a frame for the fog colour instead of at every pixel */
  const tone = (c, out) => {
    if (!XQ.tier){ out.x = c.r; out.y = c.g; out.z = c.b; return; }
    const e = renderer.toneMappingExposure / .6, q = [c.r * c.r * e, c.g * c.g * e, c.b * c.b * e], M = (a, v) => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
    const i = M([.59719, .35458, .04823, .07600, .90834, .01566, .02840, .13383, .83777], q).map(x => (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081));
    const f = M([1.60475, -.53108, -.07367, -.10208, 1.10813, -.00605, -.00327, -.07276, 1.07602], i).map(x => Math.sqrt(Math.max(0, Math.min(1, x)))), l = f[0] * .2126 + f[1] * .7152 + f[2] * .0722;
    const o = [c.r, c.g, c.b].map((x, k) => { const s = x < .6 ? x : 1 - .4 * Math.exp(-(x - .6) / .4); return s + (Math.max(0, l + (f[k] - l) * 1.1) - s) * XTone.K; }), n = Math.max(0, o[1] - Math.max(o[0], o[2]));
    out.x = o[0] + .16 * n; out.y = o[1] - .22 * n; out.z = o[2];
  };

  /* ---------- every frame ---------- */
  let T0 = 0;
  function tick(dt, T){
    const out = XWeather.outside(), lamp = Math.min(1, bulbMat.emissiveIntensity), hole = typeof mode !== 'undefined' && mode === 'hole';
    U.lookK.value.x = out ? lamp : 0; U.lookK.value.y = k.ao * (hole ? 0 : 1); U.lookK.value.w = wx.wet; U.lookK.value.z = out && Math.abs(camera.position.x) < 2500 && Math.abs(camera.position.z) < 2500 ? 1 : 0;   /* z: no rain streaks on walls in rooms and film sets */
    const nt = st.night = Math.max(0, Math.min(1, 1 - (sun.intensity * (1 - cur.moon) - .15) / .6)), fl = k.flood * (.2 + .8 * nt) * (1 - .7 * Math.min(1, hemi.intensity * (1 - cur.moon) * Math.max(wx.rain, wx.storm, wx.cloud) * 1.6)); U.lookFlood.value.x = fl; U.lookFlood.value.y = fl * .76; U.lookFlood.value.z = fl * .47; U.lookFlood.value.w = .8 - .62 * Math.max(0, Math.min(1, (camera.position.y - 50) / 200)) * (1 - Math.max(wx.rain, wx.haze));   /* w: the thin haze. On a clear day it lifts as you climb, so the overview keeps its colours */   /* at dusk the sun still does the work: the floodlights only fade in */
    U.lookLamp.value.x = k.lamp; U.lookLamp.value.y = k.lamp * .74; U.lookLamp.value.z = k.lamp * .42;
    const c3 = (u, c, k3) => { u.value.x = c.r * k3; u.value.y = c.g * k3; u.value.z = c.b * k3; };
    U.lookTime.value.x = REDUCED ? 0 : T % 1000; U.lookTime.value.y = REDUCED ? 0 : wx.rain; c3(U.lookHor, skyU.hor.value, 1); c3(U.lookTop, skyU.top.value, 1);
    const li = U.lookLit.value; li.x = hemi.color.r * hemi.intensity + sun.color.r * sun.intensity * .3; li.y = hemi.color.g * hemi.intensity + sun.color.g * sun.intensity * .3; li.z = hemi.color.b * hemi.intensity + sun.color.b * sun.intensity * .3; li.w = 1.2 / scene.fog.far; U.lookTime.value.w = skyU.cDrift.value; U.lookWind.value.x = U.lookTime.value.x; U.lookWind.value.y = REDUCED || !XQ.tier ? 0 : gfxU.wind.value;
    { const lo = skyU.low.value, a = U.lookCld.value, c = cloudMat.color, s = skyU.sunCol.value, f = (x, y) => x * ((.8 + .26 * y) * (1 - .85 * lo) + (y * 1.02 + .06) * .85 * lo) * .92; a.x = f(c.r, s.r); a.y = f(c.g, s.g); a.z = f(c.b, s.b); a.w = skyU.cK.value.x; }
    const oc = Math.max(wx.cloud, wx.storm, wx.rain * .7), sy = cur.d.y;
    skyU.low.value = Math.max(0, Math.min(1, (.62 - sy) / .4)) * Math.min(1, sun.intensity) * (1 - oc) * (cur.moon > .3 ? 0 : 1);
    skyU.cK.value.set(cloudMat.opacity * (1 - oc) * (1 - wx.haze * .8), out ? oc : 0, Math.max(wx.storm, wx.rain * .4), (1 - oc) * (1 - wx.haze) * Math.min(1, cur.cloud) * .5);
    tone(scene.fog.color, U.lookFogC.value); U.lookFogC.value.w = out ? skyU.cK.value.y * (.10 + .30 * skyU.cK.value.z) : 0;
    if (dt > 0 && !REDUCED) skyU.cDrift.value = (skyU.cDrift.value + dt * .00035) % 1;
    /* the picture from above: once everything is in place, again when the graphics context came back */
    if (st.want && ++st.at > 4 && window.XPerf && typeof gateCleared !== 'undefined' && gateCleared && !hole){ st.want = false; mark(); try { bake(); } catch(e){ console.error(e); } }
    if (++T0 % 300 === 0) mark();
  }
  /* the soft glow (高清) is for lamps after dark: under a bright sunset sky the same amount washes the picture out */
  { const base = gfxPost.bloom; gfxPost.bloom = k2 => base(k2 * (.35 + .65 * (st.night || 0))); }
  canvas.addEventListener('webglcontextrestored', () => { st.want = true; st.at = 0; });
  let tier0 = XQ.tier > 0; XQ.onChange(() => { if ((XQ.tier > 0) !== tier0){ tier0 = XQ.tier > 0; st.want = true; } });
  return {cloudV:PXR / CH, U, k, st, tick, bake, rebake(){ st.want = true; }, BOX, share, v4, noisePic, cloudPic, mark};
})();
{ const base = gfxRender; gfxRender = function(dt, T){ LOOK.tick(dt, T); base(dt, T); }; }
