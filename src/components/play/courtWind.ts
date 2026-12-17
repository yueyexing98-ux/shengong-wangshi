// 微风从水面掠到近处。每根枝梢的弯曲量取决于它离枝杈的距离、叶子的重量和风到达的时刻。
// 画框内铺一张小三角网，只让柔软处的顶点响应风力，檐柱、桥、台阶和栏杆不参与。
export const twigVertex=`#version 300 es
precision highp float;
precision highp int;
uniform float clock;
uniform int plant;
uniform int weather;
uniform vec3 sun;
out vec2 origin;
out vec2 position;
const vec2 size=vec2(810.,486.);

float wind(float phase,float t){
  float front=.67+.33*sin(.47*t-phase*.61+.38*sin(t*.33));
  return front*(.88*sin(t*1.27-phase)+.32*sin(t*2.09-phase*1.38)+.22*sin(t*.713+phase*.58));
}
void main() {
  vec2 p=vec2(float(gl_VertexID%163)*5.,min(486.,float(gl_VertexID/163)*5.));
  float x=p.x,y=p.y;
  float t=clock;
  float force=weather==2?1.32:weather==3?.72:1.;
  vec2 bend=vec2(0.);
  float gust=wind(x*.009+y*.005,t);
  float tip=smoothstep(205.,565.,x)*(1.-smoothstep(544.,599.,x))*(1.-smoothstep(137.,168.,y));
  float cover=smoothstep(141.,179.,y+x*.41)*smoothstep(20.,44.,length(p-sun.xy));
  float flex=plant==3?.64:1.;
  bend+=vec2(gust*.49,-gust*2.62+sin(t*2.7-x*.042)*.37)*tip*flex*cover;
  float petiole=smoothstep(91.,172.,y)*(1.-smoothstep(158.,194.,y))*
    smoothstep(96.,141.,x)*(1.-smoothstep(231.,341.,x));
  if(plant==1){
    // 柳条悬垂，波峰从枝头向下传，几簇相邻的叶子略有时差。
    float hanging=smoothstep(73.,206.,y)*smoothstep(95.,121.,x)*(1.-smoothstep(375.,420.,x))*
      (1.-smoothstep(153.,184.,y)*smoothstep(206.,284.,x))*(1.-smoothstep(236.,294.,y));
    float w=wind(x*.017+y*.014+.47*sin(x*.072),t);
    bend+=vec2(6.6*w+.62*sin(t*3.1-x*.09-y*.08),1.12*w-.37*w*w)*hanging*cover;
  }else{
    bend+=vec2(1.84*gust,.89*wind(x*.018,t))*petiole*flex;
  }
  // 水边松树左侧的嫩梢，比檐下桃枝更远，摆幅也小。
  float needles=smoothstep(411.,464.,x)*(1.-smoothstep(530.,560.,x))*
    smoothstep(175.,213.,y)*(1.-smoothstep(243.,270.,y));
  bend+=vec2(.49,-.83)*needles*wind(x*.025+y*.014,t)*flex;
  float pendant=(1.-smoothstep(5.,15.,abs(x-78.)))*smoothstep(220.,270.,y)*(1.-smoothstep(273.,284.,y));
  float swing=wind(1.8+y*.011,t);
  bend+=vec2(2.54*swing,-.12*swing*swing)*pendant;
  float nearLeaf=smoothstep(660.,719.,x)*smoothstep(399.,427.,y)*(1.-smoothstep(424.,477.,y));
  bend+=vec2(1.58,.58)*wind(6.+x*.036+y*.024,t)*nearLeaf;
  bend*=smoothstep(vec2(0.),vec2(15.),min(p,size-p));
  origin=p;
  position=p+bend*force;
  gl_Position=vec4((position/size*2.-1.)*vec2(1.,-1.),0.,1.);
}`

// 单独的天空深度层。两股不同高度的气流携带水汽向前，逐尺度加入小涡流。
// 使用可平铺的随机场，没有一左一右往返的图层，也没有画出的云边线。
export const airFragment=`#version 300 es
precision highp float;
precision highp int;
uniform float clock;
uniform int hour;
uniform int weather;
uniform vec3 sun;
uniform sampler2D art;
uniform sampler2D noiseField;
in vec2 origin;
in vec2 position;
out vec4 frag;
const vec2 size=vec2(810.,486.);

float dust(vec2 q){
  vec2 a=fract(q);
  vec2 uv=(floor(q)+a*a*(3.-2.*a)+.5)/256.;
  return texture(noiseField,uv).r;
}
float vapour(vec2 p,float t){
  // 高云纤细，低云稍暗。随气流伸展，边缘不断聚散。
  vec2 q=vec2((p.x-t*4.6)/104.,(p.y+p.x*.119)/27.)+vec2(73.2,139.);
  float curl=dust(q*.69+vec2(t*.026,-t*.018));
  q+=vec2(curl*.7,dust(q*.87+vec2(.05*t,24.))*.59);
  vec2 r=q*2.16+vec2(5.7-t*.019,15.);
  vec2 f=r*2.19+vec2(20.36-t*.043,clock*.014);
  float n=.46*dust(q)+.29*dust(r)+.145*dust(f)+.07*dust(f*2.26)+.035*dust(f*5.13);
  float high=smoothstep(.51,.81,n)*(.6+.56*curl);
  vec2 lower=vec2((p.x-2.37*t)/145.,(p.y+.085*p.x)/49.)+6.38;
  float layer=.6*dust(lower)+.25*dust(lower*2.18)+.15*dust(lower*5.+curl*.68);
  return high+smoothstep(.54,.8,layer)*.55;
}
float halo(vec2 d){
  float h=1./(1.+dot(d,d));
  return h*h;
}
void main(){
  vec2 p=position;
  vec4 paint=texture(art,origin/size);
  vec4 fixedPaint=texture(art,p/size);
  // 只有枝叶挡住天空时才采样移动网格，日月、星点与原画的远景保持在原处。
  vec3 c=mix(paint.rgb,fixedPaint.rgb,smoothstep(.97,1.,min(paint.a,fixedPaint.a)));
  vec2 beam=p-sun.xy;
  float t=clock;
  if(paint.a>.003){
    float fog=vapour(p,t)*paint.a*(1.-smoothstep(204.,275.,p.y));
    float shine=smoothstep(2.,57.,length(beam));
    if(weather==0){
      vec3 tone=hour==4?vec3(.12,.132,.144):hour==3?vec3(.51,.34,.27):vec3(.47,.411,.34);
      c+=fog*(tone*(1.-c)*.82-vec3(.016,.021,.029));
      if(hour!=4)c-=vec3(.061,.069,.091)*fog*(1.-shine);
    }else{
      c+=fog*((hour==4?.042:.115)-c*(weather==2?.48:.33));
    }
  }
  if(weather==0 && hour<3 && beam.y>0.){
    float angle=beam.x/(beam.y+20.);
    float light=smoothstep(10.,109.,beam.y)*(1.-smoothstep(228.,377.,p.y))*smoothstep(48.,174.,p.x);
    float gap=dust(vec2(angle*5.-t*.102,4.16+.03*t))*.7+dust(vec2(angle*14.+t*.081,67.18))*.3;
    c+=vec3(1.,.87,.58)*light*max(0.,.78-abs(angle+.34)*.5)*(.103*gap-.044);
  }
  if(hour>=3){
    // 烛火的长短明灭彼此独立。窗棂留暗，透光的绢纸才参与亮度变化。
    float a=halo((p-vec2(78.2,173.))/vec2(30.,41.));
    float b=halo((p-vec2(744.,269.))/vec2(46.,28.));
    float porch=halo((p-vec2(635.,262.))/vec2(14.,20.));
    float luminance=smoothstep(.05,.53,c.r);
    float fl=(sin(t*3.42)+.37*sin(t*8.25)+.57*sin(t*1.21))*.065;
    float lamp=(sin(t*1.72+p.x*.064)+.42*sin(t*4.41)+.32*cos(t*3.13-p.y*.078))*.065;
    c+=vec3(.82,1.,.47)*(a*fl+b*lamp+porch*(.03*sin(t*5.1)-fl))*(.21+.79*luminance);
  }
  frag=vec4(c,1.);
}`
