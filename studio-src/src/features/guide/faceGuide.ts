/* 人脸参考图（纯文字 SVG，不依赖 3D 引擎，模板和设置面板直接用） */
/** 编辑器里用的人脸参考图（正面脸部轮廓，宽 = 15 厘米） */
export function faceGuideImage(): string {
  const W = 600, H = 600;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="100%" height="100%" fill="#eef3fb"/>
<g fill="none" stroke="#5b7fd6" stroke-width="6" stroke-linecap="round">
<ellipse cx="300" cy="300" rx="190" ry="245" fill="#f9e3d3" stroke="#d9a989"/>
<path d="M175 245 q45 -30 90 0 M335 245 q45 -30 90 0" stroke="#7a5a48"/>
<ellipse cx="220" cy="280" rx="34" ry="20" fill="#fff" stroke="#7a5a48"/><circle cx="220" cy="280" r="10" fill="#3b3b3b" stroke="none"/>
<ellipse cx="380" cy="280" rx="34" ry="20" fill="#fff" stroke="#7a5a48"/><circle cx="380" cy="280" r="10" fill="#3b3b3b" stroke="none"/>
<path d="M300 300 v70 q-20 12 0 16" stroke="#c98c6c"/>
<path d="M235 440 q65 40 130 0" stroke="#d9606a" stroke-width="8"/>
</g>
<text x="300" y="40" font-size="26" text-anchor="middle" fill="#5b7fd6" font-family="sans-serif">人脸参考（宽 15 厘米）</text>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
