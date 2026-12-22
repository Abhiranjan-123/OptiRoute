'use client';
import { useEffect, useRef } from 'react';
export default function HeroMapAnimation() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;
    let width = (canvas.width = canvas.parentElement.clientWidth);
    let height = (canvas.height = canvas.parentElement.clientHeight);
    const handleResize = () => {
      if (!canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.clientWidth;
      height = canvas.height = canvas.parentElement.clientHeight;
    };
    window.addEventListener('resize', handleResize);
    const nodeCount = 14;
    let nodes = [];
    let tourOrder = [];
    let activeEdgeIndex = 0;
    let edgeProgress = 0;
    function initRoute() {
      nodes = Array.from({ length: nodeCount }, (_, i) => ({
        id: i,
        x: width * (0.1 + Math.random() * 0.8),
        y: height * (0.15 + Math.random() * 0.7),
        pulse: Math.random() * Math.PI * 2,
      }));
      const visited = new Set([0]);
      tourOrder = [0];
      while (tourOrder.length < nodeCount) {
        const last = nodes[tourOrder[tourOrder.length - 1]];
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < nodeCount; i++) {
          if (!visited.has(i)) {
            const d = Math.hypot(nodes[i].x - last.x, nodes[i].y - last.y);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
        }
        visited.add(bestIdx);
        tourOrder.push(bestIdx);
      }
      tourOrder.push(0);
      activeEdgeIndex = 0;
      edgeProgress = 0;
    }
    initRoute();
    function drawMapGrid() {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      const step = 45;
      for (let x = 0; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
    }
    function render() {
      drawMapGrid();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#38bdf8';
      for (let i = 0; i < activeEdgeIndex; i++) {
        const from = nodes[tourOrder[i]];
        const to = nodes[tourOrder[i + 1]];
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
      if (activeEdgeIndex < tourOrder.length - 1) {
        const from = nodes[tourOrder[activeEdgeIndex]];
        const to = nodes[tourOrder[activeEdgeIndex + 1]];
        const currX = from.x + (to.x - from.x) * edgeProgress;
        const currY = from.y + (to.y - from.y) * edgeProgress;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(currX, currY);
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(currX, currY, 4.5, 0, Math.PI * 2);
        ctx.fill();
        edgeProgress += 0.045;
        if (edgeProgress >= 1) {
          edgeProgress = 0;
          activeEdgeIndex++;
        }
      } else {
        edgeProgress += 0.015;
        if (edgeProgress >= 1.2) initRoute();
      }
      const selectedSet = new Set(tourOrder.slice(0, activeEdgeIndex + 1));
      nodes.forEach((node, idx) => {
        node.pulse += 0.06;
        const isSelected = selectedSet.has(idx);
        const isDepot = idx === 0;
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, 9 + Math.sin(node.pulse) * 3, 0, Math.PI * 2);
          ctx.fillStyle = isDepot ? 'rgba(251, 191, 36, 0.25)' : 'rgba(56, 189, 248, 0.25)';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(node.x, node.y, isDepot ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = isDepot ? '#fbbf24' : isSelected ? '#38bdf8' : '#64748b';
        ctx.fill();
      });
      animationFrameId = requestAnimationFrame(render);
    }
    render();
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);
  return (
    <section className="relative w-full h-[40vh] min-h-[280px] overflow-hidden bg-slate-900 border-b border-slate-800">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="absolute top-4 left-4 sm:left-8 bg-slate-900/80 border border-sky-500/30 text-sky-300 px-3.5 py-1.5 rounded-full text-xs font-mono flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
        LIVE TSP HEURISTIC SIMULATION • 2-OPT / MULTI-START
      </div>
    </section>
  );
}
