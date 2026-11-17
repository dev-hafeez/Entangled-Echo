import React from 'react';
import { EntangledMark } from './EntangledLogo';

export function OrbitalDiagram() {
  return (
    <div className="flex flex-col items-center justify-center w-full max-w-md mx-auto">
      <div className="relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center">
        <svg
          viewBox="0 0 320 320"
          className="w-full h-full overflow-visible"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Subtle background glow */}
          <circle cx="160" cy="160" r="140" fill="#20372d" fillOpacity="0.02" />

          {/* Faint crosshair axes */}
          <line
            x1="160"
            y1="20"
            x2="160"
            y2="300"
            stroke="#285a49"
            strokeOpacity="0.08"
            strokeDasharray="4 4"
          />
          <line
            x1="20"
            y1="160"
            x2="300"
            y2="160"
            stroke="#285a49"
            strokeOpacity="0.08"
            strokeDasharray="4 4"
          />

          {/* Ring 1 (Inner Ellipse) - Dark Forest Green */}
          <ellipse
            cx="160"
            cy="160"
            rx="65"
            ry="45"
            transform="rotate(-25 160 160)"
            stroke="#285a49"
            strokeWidth="1.2"
            strokeOpacity="0.6"
          />

          {/* Ring 2 (Middle Ellipse) - Fresh Pale Green */}
          <ellipse
            cx="160"
            cy="160"
            rx="105"
            ry="68"
            transform="rotate(35 160 160)"
            stroke="#b7e9a5"
            strokeWidth="1.5"
            strokeOpacity="0.85"
          />

          {/* Ring 3 (Outer Ellipse) - Light Sage Green (Recolored green/sage, NEVER purple) */}
          <ellipse
            cx="160"
            cy="160"
            rx="140"
            ry="92"
            transform="rotate(-15 160 160)"
            stroke="#8eb69b"
            strokeWidth="1.2"
            strokeOpacity="0.75"
          />

          {/* Connector lines to nodes */}
          <line
            x1="160"
            y1="160"
            x2="245"
            y2="105"
            stroke="#285a49"
            strokeOpacity="0.2"
            strokeDasharray="2 2"
          />
          <line
            x1="160"
            y1="160"
            x2="85"
            y2="215"
            stroke="#285a49"
            strokeOpacity="0.2"
            strokeDasharray="2 2"
          />
          <line
            x1="160"
            y1="160"
            x2="120"
            y2="80"
            stroke="#285a49"
            strokeOpacity="0.2"
            strokeDasharray="2 2"
          />

          {/* Orbital Nodes along rings */}
          {/* Node 1 on Ring 1 */}
          <circle cx="215" cy="135" r="4" fill="#20372d" />
          <circle cx="215" cy="135" r="7" stroke="#285a49" strokeOpacity="0.3" strokeWidth="1" />

          {/* Node 2 on Ring 2 */}
          <circle cx="245" cy="105" r="5" fill="#b7e9a5" stroke="#20372d" strokeWidth="1.5" />
          <circle cx="100" cy="225" r="4.5" fill="#b7e9a5" stroke="#20372d" strokeWidth="1" />

          {/* Node 3 on Ring 3 */}
          <circle cx="45" cy="130" r="4" fill="#8eb69b" />
          <circle cx="280" cy="195" r="4.5" fill="#8eb69b" stroke="#20372d" strokeWidth="1" />
          <circle cx="120" cy="80" r="3.5" fill="#285a49" />
        </svg>

        {/* Center EntangledEcho Mark */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-14 h-14 rounded-2xl bg-white border border-[#d8e3d5] shadow-[0_4px_16px_rgba(32,55,45,0.08)] flex items-center justify-center text-[#20372d]">
            <EntangledMark size={28} color="#20372d" />
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs sm:text-sm font-medium tracking-wide text-[#607067] text-center">
        Many signals. One clear direction.
      </p>
    </div>
  );
}
