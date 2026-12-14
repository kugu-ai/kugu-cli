import {readFileSync} from 'node:fs'

const messages={
  success:["You’re signed in.","Kugu CLI is ready on this computer.","Close this tab and return to your terminal."],
  cancelled:["Sign-in cancelled.","Kugu CLI didn’t connect.","Run kugu login in your terminal to try again."],
  failed:["Sign-in failed.","Kugu CLI couldn’t finish connecting.","Run kugu login in your terminal to try again."]
}

export function signInPage(status){
  const [title,message,hint]=messages[status]
  const swan=readFileSync(new URL('./swan.webp',import.meta.url)).toString('base64')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${title} Kugu CLI</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#050506;color:#f6f7f9;font-family:system-ui,-apple-system,sans-serif}
main{min-height:100vh;min-height:100svh;display:grid;align-items:center;position:relative;isolation:isolate;padding:110px 8vw}
.brand{position:absolute;top:6vh;left:8vw;display:flex;align-items:center;gap:9px;font-size:29px;font-weight:700;letter-spacing:-.06em}
.brand svg{width:32px;fill:currentColor}
img{position:absolute;right:0;top:0;width:65%;height:100%;object-fit:cover;object-position:65% center;z-index:-1;mix-blend-mode:screen;mask-image:linear-gradient(90deg,transparent,#000 36%)}
section{max-width:49vw}
.label{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:550;color:#b5dcff}
.label svg{width:21px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
h1{font-size:clamp(36px,5.55vw,104px);line-height:1.06;letter-spacing:-.065em;font-weight:560;margin:19px 0 24px;text-wrap:balance}
p{font-size:clamp(16px,1.48vw,24px);line-height:1.6;letter-spacing:-.018em;margin:0;color:#b9bec7}
@media(max-width:800px),(max-aspect-ratio:1/1){
main{padding:0 7vw 10svh;align-content:start}
.brand{top:28px;left:7vw;font-size:24px}
.brand svg{width:26px}
img{position:relative;width:100vw;margin-left:-7vw;height:46svh;min-height:240px;object-position:50% 37%;mask-image:linear-gradient(#000 63%,transparent)}
section{max-width:none}
h1{font-size:clamp(32px,9.7vw,62px);margin:14px 0 18px}
p{font-size:clamp(15px,3.7vw,19px)}
}
</style>
</head>
<body><main>
<div class="brand"><svg viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" d="M52 6H76V14H84V22H98V30H74V22H60V38H68V46H76V54H84V78H76V86H68V94H28V86H20V78H12V62H4V38H12V46H44V54H52V62H60V54H52V46H44V14H52Z M20 62V70H36V78H52V70H36V62Z"/></svg>kugu</div>
<img alt="" src="data:image/webp;base64,${swan}">
<section>
<div class="label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 5 7 7-7 7m9 0h8"/></svg>Kugu CLI</div>
<h1>${title}</h1>
<p>${message}</p><p>${hint}</p>
</section>
</main></body></html>`
}
