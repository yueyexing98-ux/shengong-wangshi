import {memo} from 'react'
import './gate-scenery.css'

/** 每只归鸟各自振翅、滑翔；整群的路线沿月亮下缘穿过两道屋脊之间的天空。 */
function Swallow({x,y,size}:{x:number;y:number;size:number}) {
  return <g className="returning-bird" transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-7 0 Q-5 -1 -3 -1.1 Q0 -2 5 0 L10 -1.5 7 .7 9 2.4 4 1.2 Q-2 2 -4 .6Z"/>
    <g className="bird-wings">
      <path d="M-2 1Q-9 -8 -17 -9Q-7 -11 2 -1L4 1ZM-1 0Q5 -11 16 -12Q9 -9 4 1Z"/>
    </g>
  </g>
}

function ReturnFlight({distant=false}:{distant?:boolean}){
  return <g className={distant?'return-flight distant-flight':'return-flight'} fill="#422a30">
    <Swallow x={0} y={0} size={.85}/>
    <Swallow x={39} y={-15} size={.69}/>
    {!distant && <Swallow x={67} y={13} size={.56}/>}
    {!distant && <Swallow x={98} y={-20} size={.5}/>}
  </g>
}

export default memo(function GateScenery({portrait}:{portrait:boolean}){
  // 坐标以两张原画的像素为准。天空按月心对齐，远城和灯罩另行定位。
  return <div className="gate-paint" aria-hidden="true">
    <div className="gate-art">
      <svg viewBox={portrait?'0 0 1254 1254':'0 0 1672 941'} focusable="false">
        <defs>
          {/* 线条本身两端收细，滤镜边界留出足够的透明区。只用静态噪声打散轮廓。 */}
          <filter id="gate-wash" x="-30%" y="-180%" width="160%" height="460%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".011 .038" numOctaves="3" seed="23" result="folds"/>
            <feDisplacementMap in="SourceGraphic" in2="folds" scale="25" xChannelSelector="R" yChannelSelector="G"/>
            <feGaussianBlur stdDeviation="8 4.6"/>
          </filter>
          <radialGradient id="gate-shadow">
            <stop stopColor="#6b200d"/><stop offset="1" stopColor="#7c260c" stopOpacity="0"/>
          </radialGradient>
          <radialGradient id="gate-amber">
            <stop stopColor="#fffaad"/><stop offset=".34" stopColor="#ffbb52" stopOpacity=".84"/>
            <stop offset="1" stopColor="#ff9035" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <g transform={portrait?undefined:'translate(601 -85)'}>
          <g className="gate-cirrus">
            <g filter="url(#gate-wash)" fill="#ffd2b2">
              <path d="M155 355 C233 343 218 350 262 334 S327 328 370 313 Q347 326 310 329 T227 351Z"/>
              <path d="M214 364 Q262 346 314 344 Q269 353 214 364Z" opacity=".55"/>
            </g>
          </g>
          <g className="gate-cirrus high-cloud">
            <path filter="url(#gate-wash)" fill="#ffcfab"
              d="M318 303 Q375 282 417 280 T517 255 Q464 278 438 282 T375 296Z"/>
          </g>
          <ReturnFlight/><ReturnFlight distant/>
        </g>
        {/* 两版原画各自沿楼宇之间的留白布雾。让雾自然散开，不在檐角裁切。 */}
        <g fill="#efc6ae">
          <g className="gate-haze">
            <g filter="url(#gate-wash)">
              <path d={portrait?
                'M366 580 Q423 572 453 575 T531 568 Q565 562 628 567 Q558 570 518 582 T443 587 Q406 581 366 580Z':
                'M958 463 Q1002 456 1032 459 T1103 452 Q1147 442 1170 450 Q1132 451 1093 463 T1022 469 Q990 464 958 463Z'}/>
              <path opacity=".6" d={portrait?
                'M401 601 Q442 585 479 598 T552 602 Q501 616 465 603 T401 601Z':
                'M979 488 Q1017 474 1058 482 T1148 479 Q1104 499 1053 489 T979 488Z'}/>
            </g>
          </g>
          <g className="gate-haze low-haze">
            <g filter="url(#gate-wash)" fill="#e5bca5">
              <path d={portrait?
                'M174 679 Q244 667 282 673 T411 666 Q380 687 333 685 T259 681 Q214 682 174 679Z':
                'M797 553 Q843 542 869 548 T999 543 Q959 562 911 560 T842 555 Q817 556 797 553Z'}/>
              <path d={portrait?
                'M332 736 Q369 743 429 734 T561 742 Q487 741 461 748 T381 750 Q365 741 332 736Z':
                'M945 623 Q977 628 1018 618 T1099 623 Q1073 621 1048 632 T988 633 Q970 626 945 623Z'}/>
            </g>
          </g>
        </g>
        <g fill="url(#gate-amber)" className="gate-lights" transform={portrait?'translate(247 626)':'translate(866 509)'}>
          <ellipse cx="-61" rx="54" ry="17"/><ellipse cx="59" rx="43" ry="18"/>
        </g>
        <g transform={portrait?'translate(1141 343)':'translate(1583 249)'}>
          <ellipse className="lamp-shade" fill="url(#gate-shadow)" rx="54" ry="79"/>
          <ellipse className="lamp-aura" fill="url(#gate-amber)" rx="142" ry="158"/>
          <ellipse className="lamp-flame" fill="url(#gate-amber)" rx="49" ry="75"/>
        </g>
        <g transform={portrait?'translate(420 165)':'translate(1071 118)'}>
          <path className="gate-petal" d="M0 0Q6 -7 23 -7Q19 7 0 0" fill="#ffb39a"/>
        </g>
      </svg>
    </div>
  </div>
})
