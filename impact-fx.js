"use strict";

(() => {
  const TAU = Math.PI * 2;
  const colors = ["#ebb26f", "#efb37c", "#a8a7ff", "#bce8cc"];
  const random = (min, max) => min + (max - min) * Math.random();
  function star(c, x, y, wide, tall, fill) {
    c.fillStyle = fill; c.beginPath(); c.moveTo(x - wide, y);
    c.lineTo(x - wide * .13, y - tall * .16); c.lineTo(x, y - tall);
    c.lineTo(x + wide * .12, y - tall * .14); c.lineTo(x + wide, y);
    c.lineTo(x + wide * .12, y + tall * .14); c.lineTo(x, y + tall);
    c.lineTo(x - wide * .13, y + tall * .16); c.closePath(); c.fill();
  }
  function ellipse(c, x, y, w, h, color, thickness = 1) {
    c.strokeStyle = color; c.lineWidth = thickness; c.beginPath(); c.ellipse(x, y, Math.max(.1,w), Math.max(.1,h), 0, 0, TAU); c.stroke();
  }

  class ArchiveImpact {
    constructor(reduced) { this.reduced = reduced; this.reset(); }
    reset() { this.pieces = []; this.flashes = []; this.kick = null; }
    event(e, sim, floor, actor, bossHeight) {
      const material = colors[sim.stage];
      if (e.type === "bossHit" || e.type === "playerHit") {
        const target = e.type === "bossHit";
        const point = target ? actor.hit(e, sim, floor) : { x: e.x, y: floor - 78 };
        const face = e.face || 1, heavy = e.heavy;
        const tint = target ? material : "#e49b86";
        this.flashes.push({ ...point, heavy, tint, face, angle: target && e.variant ? -.47 : .40, age: 0, life: heavy ? .16 : .115 });
        this.kick = { face, strength: heavy ? 4.1 : 2.15, age: 0, duration: heavy ? .20 : .14 };
        for (let i = 0, count = this.reduced ? 4 : heavy ? 22 : 13; i < count; i++) {
          const back = i % 5 === 0 ? -1 : 1, speed = random(35, heavy ? 245 : 165);
          const angle = random(-1.05, .53) + (e.variant ? -.25 : .1);
          this.pieces.push({ ...point, vx: face * back * speed * Math.cos(angle), vy: Math.sin(angle) * speed - 25,
            gravity: random(130,270), size: random(1.1, heavy ? 3.8 : 2.8), spin: random(-8,8), age: 0,
            life: random(.17,.48), type: target && i % 3 === 0 ? ["bronze","page","crystal","scale"][sim.stage] : "spark", tint: i % 4 === 0 ? "#f6ffff" : tint });
        }
        const numberY = Math.min(point.y - 24, floor - (target ? bossHeight : 150) - 5);
        this.pieces.push({ type: "number", x: e.victimX + face * 14, y: numberY, vx: face * 9, vy: -29, gravity: 18,
          age: 0, life: .66, text: String(e.damage), tint: target ? "#fff2d6" : "#ffc3b2" });
      } else if (e.type === "footstep" || e.type === "roll") {
        const roll = e.type === "roll", face = e.face || 1;
        for (let i = 0, n = this.reduced ? 1 : roll ? 7 : 3; i < n; i++) {
          this.pieces.push({ type: "dust", x: e.x + face * (roll ? -8 : 7), y: floor - 1, vx: -face * random(12,roll ? 99 : 48),
            vy: random(-40,-13), gravity: 78, size: random(1.1,roll ? 3.0 : 2.1), age: 0, life: random(.14,.30), tint: "#b2a797" });
        }
      } else if (e.type === "phase" || e.type === "restored") {
        const shift = e.type === "phase", tint = shift ? material : "#a2dfce";
        for (let i = 0, n = this.reduced ? 6 : shift ? 30 : 15; i < n; i++) {
          const a = TAU * i / n, radius = shift ? 34 : 15;
          this.pieces.push({ type: "mote", x: e.x + Math.cos(a) * radius, y: floor - (shift ? 85 : 73) + Math.sin(a) * radius,
            vx: Math.cos(a) * (shift ? 70 : 18), vy: Math.sin(a) * (shift ? 54 : 10) - 25,
            gravity: -24, size: random(1.4,3), age: 0, life: random(.35,.75), tint });
        }
      }
    }
    camera(c) {
      if (!this.kick || this.reduced) return;
      const k = this.kick, t = k.age / k.duration;
      const pulse = Math.cos(t * Math.PI * 3) * (1 - t) ** 2 * k.strength;
      c.translate(-k.face * pulse, pulse * .32);
    }
    draw(c, dt, stopped) {
      const visualDt = dt * (stopped ? .42 : 1);
      if (this.kick) {
        this.kick.age += visualDt;
        if (this.kick.age >= this.kick.duration) this.kick = null;
      }
      c.save();
      for (const f of this.flashes) {
        const t = Math.min(1, f.age / f.life), size = (f.heavy ? 37 : 24) * (1 - t * .7);
        c.save(); c.translate(f.x, f.y); c.scale(f.face, 1); c.rotate(f.angle); c.globalAlpha = (1 - t) ** .75;
        const glow = c.createRadialGradient(0,0,.4,0,0,size * .82);
        glow.addColorStop(0, f.tint + "b9"); glow.addColorStop(1, f.tint + "00");
        c.fillStyle = glow; c.fillRect(-size,-size,size*2,size*2);
        star(c,0,0,size,size*.62,f.tint); star(c,0,0,size*.68,size*.28,"#ffffef");
        if (f.heavy && !this.reduced) ellipse(c, 0, 0, 9 + 22*t, 6 + 15*t, "#f3d7ae99");
        c.restore(); f.age += visualDt;
      }
      this.flashes = this.flashes.filter(f => f.age < f.life);
      for (const p of this.pieces) {
        const t = p.age / p.life;
        c.save(); c.translate(p.x, p.y); c.globalAlpha = Math.max(0, 1 - t*t);
        if (p.type === "number") {
          c.font = "600 13px Georgia, serif"; c.textAlign = "center"; c.lineWidth = 2.3;
          c.strokeStyle = "#242623"; c.strokeText(p.text,0,0); c.fillStyle = p.tint; c.fillText(p.text,0,0);
        } else if (p.type === "spark") {
          c.strokeStyle = p.tint; c.lineWidth = p.size * .62; c.lineCap = "round"; c.beginPath(); c.moveTo(0,0); c.lineTo(-p.vx*.027,-p.vy*.027); c.stroke();
        } else if (p.type === "dust") {
          c.globalAlpha *= .58; c.fillStyle = p.tint; c.beginPath(); c.ellipse(0,0,p.size*(1+t),p.size*.67,-.2,0,TAU); c.fill();
        } else {
          if (p.spin) c.rotate(p.age * p.spin);
          const s = p.size;
          if (p.type === "page") { c.fillStyle="#eadab7"; c.fillRect(-s,-s*.6,2*s,1.3*s); c.fillStyle="#ab8c64"; c.fillRect(-s*.5,0,s,.5); }
          else if (p.type === "crystal" || p.type === "mote") star(c,0,0,s*.72,s*1.42,p.tint);
          else {
            c.fillStyle=p.tint; c.beginPath(); c.moveTo(-s,0); c.lineTo(s*.25,-s*.68); c.lineTo(s,s*.15); c.lineTo(0,s*.66); c.closePath(); c.fill();
          }
        }
        c.restore(); p.age += visualDt; p.x += p.vx * visualDt; p.y += p.vy * visualDt; p.vy += p.gravity * visualDt;
      }
      this.pieces = this.pieces.filter(p => p.age < p.life); c.restore();
    }
    wave(c, h, sim, floor) {
      const w = h.width, col = colors[sim.stage];
      c.save(); c.translate(h.x,floor-2); c.scale(h.face,1);
      if (sim.stage === 2) {
        const y = -26 + Math.sin(h.age*9)*3;
        const grad=c.createLinearGradient(-w*1.5,0,w*.18,0); grad.addColorStop(0,"#9285f900"); grad.addColorStop(1,"#c8e9ffb0");
        c.fillStyle=grad; c.beginPath(); c.moveTo(-w*1.5,y+8); c.quadraticCurveTo(-w*.7,y-5,0,y-7); c.lineTo(2,y+5); c.closePath(); c.fill();
        star(c,0,y,w*.40,17,col); star(c,0,y,10,9,"#f4fdff"); ellipse(c,0,y,w*.42,14,"#c7c4ffaa");
      } else {
        const water = sim.stage === 0;
        const fill=c.createLinearGradient(0,-56,0,1); fill.addColorStop(0,water ? "#c9e8e4" : "#ecffeb"); fill.addColorStop(.42,water ? "#72a5aa" : "#b0d6b8"); fill.addColorStop(1,water ? "#38657588" : "#699b8b88");
        c.fillStyle=fill; c.strokeStyle=water ? "#c7eff1" : "#e8fff1"; c.lineWidth=1.3;
        c.beginPath(); c.moveTo(-w*.56,0); c.bezierCurveTo(w*.17,-7,w*.32,-44,-w*.44,-55);
        c.bezierCurveTo(w*.39,-54,w*.67,-25,w*.34,0); c.closePath(); c.fill(); c.stroke();
        for(let i=0;i<3;i++) {
          c.globalAlpha=.64-i*.13; c.beginPath(); c.moveTo(-w*(.55+i*.19),-4-i*5);
          c.quadraticCurveTo(w*(.22-i*.15),-12-i*8,-w*(.18+i*.23),-39-i*7); c.stroke();
        }
        if (!water) star(c,w*.1,-28,7,10,"#f5ffe7");
      }
      c.restore();
    }
    area(c, h, range, sim, floor) {
      const [l,r]=range, x=(l+r)/2, width=r-l, t=Math.min(1,h.age/h.span), peak=Math.sin(Math.PI*Math.max(.05,t)), col=colors[sim.stage];
      c.save(); c.translate(x,floor); c.lineCap="round"; c.lineJoin="round";
      if (h.kind === "sweep" || h.kind === "lunge") {
        c.scale(h.face,1);
        const arc=c.createLinearGradient(-width/2,0,width/2,0); arc.addColorStop(0,col+"08"); arc.addColorStop(.65,col+"9c"); arc.addColorStop(1,"#fff1c8e6");
        c.fillStyle=arc; c.beginPath(); c.moveTo(-width*.5,-67); c.quadraticCurveTo(width*.12,-101+30*t,width*.5,-28+20*t);
        c.quadraticCurveTo(width*.13,-83+21*t,-width*.5,-67); c.fill();
        if (sim.stage===2) star(c,width*(t-.5),-43,15,8,"#d8deff");
      } else if (h.kind === "gap") {
        c.strokeStyle=col+"bb"; c.lineWidth=1.5;
        for (const dx of [-width*.5+2,width*.5-2]) {
          c.beginPath(); c.moveTo(dx,0); c.lineTo(dx,-128*peak); c.stroke();
          for(let j=1;j<=4;j++) star(c,dx,-j*21*peak,2.1,4.6,col);
        }
      } else {
        ellipse(c,0,-2,width*.47,4+peak*4,col+"cf",1.5);
        if (sim.stage===0 && sim.boss.phase===2) {
          for(const d of [-1,0,1]) {
            const height=(d===0?104:69)*peak, start=d*width*.23;
            c.fillStyle="#294456"; c.strokeStyle="#b0d8d5"; c.lineWidth=1.4;
            c.beginPath(); c.moveTo(start-5,0); c.bezierCurveTo(start+11,-height*.33,start-18,-height*.71,start+8,-height);
            c.quadraticCurveTo(start-4,-height*.56,start+6,0); c.closePath(); c.fill(); c.stroke();
          }
        } else if (sim.stage===1) {
          for(let j=0;j<6;j++) {
            const k=(j-2.5)/3, y=-14-((j*13+92*(1-t))%90); c.save(); c.translate(k*width*.43,y); c.rotate(k*.5-.25);
            c.fillStyle="#f4d7a7"; c.fillRect(-4,-8,8,16); c.fillStyle="#996b43"; c.fillRect(-2,-4,4,1); c.fillRect(-2,-1,3,1); c.restore();
          }
        } else if (sim.stage===2) {
          const side=h.kind==="mirror"?-1:1; c.strokeStyle=side===1?"#b9f4ff":"#ddbcff"; c.lineWidth=2.1;
          c.beginPath(); c.moveTo(side*30,-127*peak); c.lineTo(0,-7); c.stroke(); star(c,0,-12,width*.32,32*peak,"#ece4ff");
        } else if (sim.stage===3) {
          c.strokeStyle="#ddf5db"; c.lineWidth=1.7; c.beginPath();
          for(let i=0;i<=6;i++){ const a=i*TAU/6; const lx=Math.cos(a)*width*.28, ly=-40-Math.sin(a)*31*peak; if(i)c.lineTo(lx,ly);else c.moveTo(lx,ly); } c.stroke();
          star(c,0,-36,9,56*peak,"#e4f8d8");
        } else {
          for(let j=0;j<3;j++) ellipse(c,0,-13-j*9,Math.max(2,width*(.20+.08*j)*peak),5+j*2,"#e7c58bbd",1.4);
        }
      }
      c.restore();
    }
  }
  globalThis.ArchiveImpact = ArchiveImpact;
})();
