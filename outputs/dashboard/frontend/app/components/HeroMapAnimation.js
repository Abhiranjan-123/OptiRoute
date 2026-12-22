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

    // Generate map waypoints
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

      // Greedy Nearest-Neighbor ordering so lines connect cleanly like a real TSP map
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
      tourOrder.push(0); // Return to depot
      activeEdgeIndex = 0;
      edgeProgress = 0;
    }

    initRoute();

    function drawMapGrid() {
      // Subtle map background
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);

      // Street / Coordinate grid lines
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

      // Simulated highway curves
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.7);
      ctx.bezierCurveTo(width * 0.3, height * 0.2, width * 0.7, height * 0.85, width, height * 0.3);
      ctx.stroke();
    }

    function render() {
      drawMapGrid();

      // Draw completed route segments
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 8;

      for (let i = 0; i < activeEdgeIndex; i++) {
        const from = nodes[tourOrder[i]];
        const to = nodes[tourOrder[i + 1]];
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }

      // Animate current active segment
      if (activeEdgeIndex < tourOrder.length - 1) {
        const from = nodes[tourOrder[activeEdgeIndex]];
        const to = nodes[tourOrder[activeEdgeIndex + 1]];
        const currX = from.x + (to.x - from.x) * edgeProgress;
        const currY = from.y + (to.y - from.y) * edgeProgress;

        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(currX, currY);
        ctx.stroke();

        // Moving tracker dot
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
        // Pause briefly after full loop then regenerate new waypoints
        edgeProgress += 0.015;
        if (edgeProgress >= 1.2) {
          initRoute();
        }
      }

      ctx.shadowBlur = 0;

      // Draw all map pins / dots
      const selectedSet = new Set(tourOrder.slice(0, activeEdgeIndex + 1));

      nodes.forEach((node, idx) => {
        node.pulse += 0.06;
        const isSelected = selectedSet.has(idx);
        const isDepot = idx === 0;

        if (isSelected) {
          const ringRadius = 9 + Math.sin(node.pulse) * 3;
          ctx.beginPath();
          ctx.arc(node.x, node.y, ringRadius, 0, Math.PI * 2);
          ctx.fillStyle = isDepot
            ? 'rgba(251, 191, 36, 0.25)'
            : 'rgba(56, 189, 248, 0.25)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, isDepot ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = isDepot ? '#fbbf24' : isSelected ? '#38bdf8' : '#64748b';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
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

      {/* Live Telemetry Overlay Badge */}
      <div className="absolute top-4 left-4 sm:left-8 bg-slate-900/80 border border-sky-500/30 text-sky-300 px-3.5 py-1.5 rounded-full text-xs font-mono flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
        LIVE TSP HEURISTIC SIMULATION • 2-OPT / MULTI-START
      </div>
    </section>
  );
}