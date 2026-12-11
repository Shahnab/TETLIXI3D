/**
 * Minimalist Vietnamese Tết background framing inspired directly by traditional
 * Tết Lì Xì presentation artwork:
 * - Warm speckled cream rice-paper surface
 * - Left hanging string of 4 crimson-and-gold diamond plaques ("Vạn Sự Như Ý") with tassel
 * - Top-right golden Hoa Mai blossom branch with fresh spring leaves
 * - Subtle tonal floral silhouettes & warm clouds at the bottom corners
 *
 * Strictly pointer-events-none so 100% of the viewport remains interactive for 3D orbit/zoom/click.
 */
export function TetBackdropDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#260E0D]"
    >
      {/* Dramatic warm gallery spotlight focusing attention directly onto the dark-red 3D Tết card */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 62% 66% at 50% 49%, #EBD8B7 0%, #CCA77B 28%, #854E3A 56%, #401714 80%, #1E0909 100%)',
        }}
      />

      {/* Subtle speckled handmade Vietnamese rice-paper fiber texture softly concentrated in the center light */}
      <svg
        className="absolute inset-0 h-full w-full opacity-35"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="tet-rice-paper-flecks"
            width="120"
            height="120"
            patternUnits="userSpaceOnUse"
          >
            <line x1="14" y1="18" x2="20" y2="23" stroke="#C4A67A" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="68" y1="12" x2="63" y2="19" stroke="#D1B589" strokeWidth="1.0" strokeLinecap="round" />
            <line x1="102" y1="34" x2="109" y2="31" stroke="#BA9B6E" strokeWidth="1.1" strokeLinecap="round" />
            <line x1="36" y1="54" x2="43" y2="57" stroke="#CAAE83" strokeWidth="1.1" strokeLinecap="round" />
            <line x1="82" y1="64" x2="77" y2="72" stroke="#C1A376" strokeWidth="1.0" strokeLinecap="round" />
            <line x1="18" y1="92" x2="25" y2="88" stroke="#CEB286" strokeWidth="1.1" strokeLinecap="round" />
            <line x1="58" y1="104" x2="64" y2="110" stroke="#BF9F72" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="104" y1="94" x2="99" y2="101" stroke="#CEB388" strokeWidth="1.0" strokeLinecap="round" />
            <circle cx="48" cy="28" r="1.0" fill="#C9AC81" />
            <circle cx="94" cy="52" r="0.95" fill="#D5BA8F" />
            <circle cx="28" cy="76" r="1.0" fill="#C5A87D" />
          </pattern>
          <radialGradient id="tet-paper-vignette" cx="50%" cy="49%" r="68%">
            <stop offset="0%" stopColor="#FFF7E4" stopOpacity="0.22" />
            <stop offset="52%" stopColor="#3B1512" stopOpacity="0.0" />
            <stop offset="100%" stopColor="#170606" stopOpacity="0.62" />
          </radialGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#tet-rice-paper-flecks)" />
        <rect width="100%" height="100%" fill="url(#tet-paper-vignette)" />
      </svg>

      {/* Subtle muted antique-gold blossom silhouettes melting into the darkened lower corners */}
      <svg
        className="absolute bottom-6 -left-10 w-32 opacity-22 sm:bottom-10 sm:-left-6 sm:w-48 md:w-56"
        viewBox="0 0 220 260"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g transform="translate(86 156)" fill="#B88E56" stroke="#3D1914" strokeWidth="2.5">
          <ellipse cx="0" cy="-46" rx="28" ry="42" />
          <ellipse cx="44" cy="-14" rx="28" ry="42" transform="rotate(72 44 -14)" />
          <ellipse cx="27" cy="38" rx="28" ry="42" transform="rotate(144 27 38)" />
          <ellipse cx="-27" cy="38" rx="28" ry="42" transform="rotate(-144 -27 38)" />
          <ellipse cx="-44" cy="-14" rx="28" ry="42" transform="rotate(-72 -44 -14)" />
          <circle cx="0" cy="0" r="14" fill="#9A6D38" stroke="none" />
        </g>
        <g transform="translate(26 44) scale(0.5)" fill="#C29A62" stroke="#3D1914" strokeWidth="2">
          <ellipse cx="0" cy="-36" rx="22" ry="34" />
          <ellipse cx="34" cy="-11" rx="22" ry="34" transform="rotate(72 34 -11)" />
          <ellipse cx="21" cy="30" rx="22" ry="34" transform="rotate(144 21 30)" />
          <ellipse cx="-21" cy="30" rx="22" ry="34" transform="rotate(-144 -21 30)" />
          <ellipse cx="-34" cy="-11" rx="22" ry="34" transform="rotate(-72 -34 -11)" />
          <circle cx="0" cy="0" r="10" fill="#9E733E" stroke="none" />
        </g>
      </svg>

      <svg
        className="absolute right-[-24px] bottom-10 w-24 opacity-20 sm:right-[-10px] sm:bottom-14 sm:w-40"
        viewBox="0 0 180 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g transform="translate(120 100) scale(0.95)" fill="#B88E56" stroke="#3D1914" strokeWidth="2.5">
          <ellipse cx="0" cy="-42" rx="26" ry="38" />
          <ellipse cx="40" cy="-12" rx="26" ry="38" transform="rotate(72 40 -12)" />
          <ellipse cx="25" cy="34" rx="26" ry="38" transform="rotate(144 25 34)" />
          <ellipse cx="-25" cy="34" rx="26" ry="38" transform="rotate(-144 -25 34)" />
          <ellipse cx="-40" cy="-12" rx="26" ry="38" transform="rotate(-72 -40 -12)" />
          <circle cx="0" cy="0" r="12" fill="#9A6D38" stroke="none" />
        </g>
      </svg>

      {/* Delicate muted antique-bronze auspicious cloud border anchoring the very bottom edge */}
      <svg
        className="absolute right-0 bottom-0 left-0 h-10 w-full opacity-42 sm:h-14"
        viewBox="0 0 1440 90"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M-20 90 C10 38, 90 28, 126 62 C158 34, 232 42, 256 76 C290 54, 348 64, 368 90 Z"
          fill="#6C3B28"
          stroke="#A8743B"
          strokeWidth="2.4"
        />
        <path
          d="M-10 90 C24 54, 82 48, 114 74 C144 54, 198 62, 218 90 Z"
          fill="#4A2118"
          stroke="#9A6832"
          strokeWidth="2"
        />
        <path
          d="M480 90 C520 56, 594 56, 626 84 C658 58, 738 56, 774 86 C810 62, 876 62, 912 90 Z"
          fill="#7A4830"
          fillOpacity="0.45"
        />
        <path
          d="M1080 90 C1106 58, 1168 54, 1198 78 C1228 46, 1304 38, 1336 66 C1372 30, 1434 38, 1460 90 Z"
          fill="#6C3B28"
          stroke="#A8743B"
          strokeWidth="2.4"
        />
        <path
          d="M1230 90 C1256 62, 1306 58, 1334 78 C1364 52, 1420 54, 1450 90 Z"
          fill="#4A2118"
          stroke="#9A6832"
          strokeWidth="2"
        />
      </svg>

      {/* LEFT SIDE: Hanging String with 4 Deep Imperial Dark-Red & Antique-Gold Diamond Plaques ("Vạn Sự Như Ý") */}
      <div className="absolute top-0 left-1.5 opacity-92 sm:left-5 md:left-9 lg:left-14">
        <svg
          className="h-auto w-[68px] drop-shadow-[0_10px_18px_rgba(14,3,3,0.52)] sm:w-[96px] md:w-[116px] lg:w-[132px]"
          viewBox="0 0 160 560"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="plaque-red" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#9C0918" />
              <stop offset="52%" stopColor="#750410" />
              <stop offset="100%" stopColor="#480209" />
            </linearGradient>
            <linearGradient id="plaque-gold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F2D480" />
              <stop offset="48%" stopColor="#C59238" />
              <stop offset="100%" stopColor="#855816" />
            </linearGradient>
            <linearGradient id="tassel-silk" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#8F0916" />
              <stop offset="58%" stopColor="#A61820" />
              <stop offset="100%" stopColor="#C98830" />
            </linearGradient>
          </defs>

          {/* Top hanging braided gold string & knots */}
          <path
            d="M118 0 C112 18, 102 34, 92 48"
            stroke="url(#plaque-gold)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <ellipse cx="111" cy="14" rx="5.5" ry="3.4" transform="rotate(-32 111 14)" fill="url(#plaque-gold)" />
          <ellipse cx="102" cy="28" rx="5.5" ry="3.4" transform="rotate(-32 102 28)" fill="url(#plaque-gold)" />
          <circle cx="93" cy="43" r="4.5" fill="#B5832C" />

          {/* Connecting gold cords & beads between the 4 diamond plaques */}
          <path
            d="M90 120 C88 129, 85 136, 83 142"
            stroke="url(#plaque-gold)"
            strokeWidth="3"
          />
          <circle cx="87" cy="131" r="4.2" fill="url(#plaque-gold)" />

          <path
            d="M84 232 C87 242, 91 250, 94 257"
            stroke="url(#plaque-gold)"
            strokeWidth="3"
          />
          <circle cx="89" cy="245" r="4.2" fill="url(#plaque-gold)" />

          <path
            d="M98 345 C98 355, 97 363, 96 371"
            stroke="url(#plaque-gold)"
            strokeWidth="3"
          />
          <circle cx="97" cy="358" r="4.2" fill="url(#plaque-gold)" />

          {/* Plaque 1: "Vạn" */}
          <g transform="translate(88 86) rotate(-5)">
            <rect
              x="-34"
              y="-34"
              width="68"
              height="68"
              rx="4"
              transform="rotate(45)"
              fill="url(#plaque-red)"
              stroke="url(#plaque-gold)"
              strokeWidth="5"
            />
            <rect
              x="-26"
              y="-26"
              width="52"
              height="52"
              rx="2"
              transform="rotate(45)"
              fill="none"
              stroke="#F7DF98"
              strokeOpacity="0.5"
              strokeWidth="1.4"
            />
            <text
              x="0"
              y="8"
              lang="vi"
              textAnchor="middle"
              fill="#FBE8A6"
              fontFamily="'Charm', 'Playfair Display', 'Be Vietnam Pro', serif"
              fontWeight="700"
              fontSize="27"
            >
              Vạn
            </text>
          </g>

          {/* Plaque 2: "Sự" */}
          <g transform="translate(82 188) rotate(3)">
            <rect
              x="-36"
              y="-36"
              width="72"
              height="72"
              rx="4"
              transform="rotate(45)"
              fill="url(#plaque-red)"
              stroke="url(#plaque-gold)"
              strokeWidth="5"
            />
            <rect
              x="-28"
              y="-28"
              width="56"
              height="56"
              rx="2"
              transform="rotate(45)"
              fill="none"
              stroke="#F7DF98"
              strokeOpacity="0.5"
              strokeWidth="1.4"
            />
            <text
              x="0"
              y="9"
              lang="vi"
              textAnchor="middle"
              fill="#FBE8A6"
              fontFamily="'Charm', 'Playfair Display', 'Be Vietnam Pro', serif"
              fontWeight="700"
              fontSize="29"
            >
              Sự
            </text>
          </g>

          {/* Plaque 3: "Như" */}
          <g transform="translate(97 302) rotate(10)">
            <rect
              x="-36"
              y="-36"
              width="72"
              height="72"
              rx="4"
              transform="rotate(45)"
              fill="url(#plaque-red)"
              stroke="url(#plaque-gold)"
              strokeWidth="5"
            />
            <rect
              x="-28"
              y="-28"
              width="56"
              height="56"
              rx="2"
              transform="rotate(45)"
              fill="none"
              stroke="#F7DF98"
              strokeOpacity="0.5"
              strokeWidth="1.4"
            />
            <text
              x="0"
              y="9"
              lang="vi"
              textAnchor="middle"
              fill="#FBE8A6"
              fontFamily="'Charm', 'Playfair Display', 'Be Vietnam Pro', serif"
              fontWeight="700"
              fontSize="27"
            >
              Như
            </text>
          </g>

          {/* Plaque 4: "Ý" */}
          <g transform="translate(94 416) rotate(-7)">
            <rect
              x="-36"
              y="-36"
              width="72"
              height="72"
              rx="4"
              transform="rotate(45)"
              fill="url(#plaque-red)"
              stroke="url(#plaque-gold)"
              strokeWidth="5"
            />
            <rect
              x="-28"
              y="-28"
              width="56"
              height="56"
              rx="2"
              transform="rotate(45)"
              fill="none"
              stroke="#F7DF98"
              strokeOpacity="0.5"
              strokeWidth="1.4"
            />
            <text
              x="0"
              y="12"
              lang="vi"
              textAnchor="middle"
              fill="#FBE8A6"
              fontFamily="'Charm', 'Playfair Display', 'Be Vietnam Pro', serif"
              fontWeight="700"
              fontSize="31"
            >
              Ý
            </text>
          </g>

          {/* Lower silk tassel flowing gently left */}
          <path
            d="M84 462 C78 474, 72 482, 68 488"
            stroke="url(#plaque-gold)"
            strokeWidth="3.2"
          />
          <circle cx="71" cy="485" r="5.5" fill="url(#plaque-gold)" />
          <path
            d="M68 489 C52 508, 42 528, 36 550 C48 544, 58 532, 66 518 C61 533, 56 544, 52 554 C64 542, 74 522, 78 494 Z"
            fill="url(#tassel-silk)"
          />
          <path
            d="M71 490 C60 510, 50 530, 44 548"
            stroke="#F6D47A"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.75"
          />
        </svg>
      </div>

      {/* TOP-RIGHT CORNER: Warm-Lit Golden Vietnamese Hoa Mai Apricot Blossom Branch */}
      <div className="absolute -top-1 -right-1 opacity-90 sm:top-0 sm:right-0">
        <svg
          className="h-auto w-[165px] drop-shadow-[0_10px_18px_rgba(16,4,3,0.48)] sm:w-[250px] md:w-[310px] lg:w-[350px]"
          viewBox="0 0 380 310"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <radialGradient id="mai-petal" cx="45%" cy="40%" r="65%">
              <stop offset="0%" stopColor="#FCE068" />
              <stop offset="68%" stopColor="#E6B21E" />
              <stop offset="100%" stopColor="#C47E0E" />
            </radialGradient>
            <radialGradient id="mai-center" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#B84B0E" />
              <stop offset="100%" stopColor="#822A06" />
            </radialGradient>
            <linearGradient id="mai-leaf" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6B8E32" />
              <stop offset="100%" stopColor="#3B5918" />
            </linearGradient>
          </defs>

          {/* Main dark woody branch entering gracefully from upper-right */}
          <path
            d="M385 112 C340 88, 294 94, 248 112 C210 126, 174 114, 148 88 C132 72, 114 58, 92 48"
            stroke="#5C3A22"
            strokeWidth="11"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M254 108 C258 76, 272 44, 296 14"
            stroke="#5C3A22"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M236 112 C214 134, 182 146, 152 144"
            stroke="#5C3A22"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M174 104 C172 78, 184 54, 204 38"
            stroke="#5C3A22"
            strokeWidth="5.5"
            strokeLinecap="round"
          />

          {/* Fresh spring emerald leaves */}
          <path d="M276 48 C294 30, 312 32, 310 52 C294 60, 280 58, 276 48 Z" fill="url(#mai-leaf)" />
          <path d="M266 56 C254 34, 240 34, 238 52 C250 62, 260 62, 266 56 Z" fill="url(#mai-leaf)" />
          <path d="M214 138 C206 158, 192 164, 184 150 C190 138, 204 134, 214 138 Z" fill="url(#mai-leaf)" />
          <path d="M226 134 C232 152, 224 166, 212 162 C208 148, 216 138, 226 134 Z" fill="url(#mai-leaf)" />
          <path d="M138 96 C126 112, 110 112, 108 98 C120 88, 132 88, 138 96 Z" fill="url(#mai-leaf)" />
          <path d="M198 42 C206 24, 220 20, 224 34 C216 44, 204 46, 198 42 Z" fill="url(#mai-leaf)" />

          {/* Reusable Hoa Mai 5-petal golden blossom clusters */}
          {[
            { x: 102, y: 58, s: 1.0, r: -14 },
            { x: 194, y: 52, s: 0.94, r: 18 },
            { x: 256, y: 100, s: 1.28, r: -8 },
            { x: 334, y: 66, s: 1.18, r: 22 },
            { x: 138, y: 136, s: 0.98, r: 12 },
            { x: 318, y: 152, s: 0.88, r: -20 },
            // Detached floating golden blossom lower-right (iconic touch from reference!)
            { x: 344, y: 232, s: 0.78, r: 28 },
          ].map((b, idx) => (
            <g key={idx} transform={`translate(${b.x} ${b.y}) rotate(${b.r}) scale(${b.s})`}>
              {[0, 72, 144, 216, 288].map((ang) => (
                <g key={ang} transform={`rotate(${ang})`}>
                  <path
                    d="M0 -6 C13 -10, 19 -28, 7 -36 C3 -38, -3 -38, -7 -36 C-19 -28, -13 -10, 0 -6 Z"
                    fill="url(#mai-petal)"
                    stroke="#DC8D12"
                    strokeWidth="0.9"
                    strokeOpacity="0.45"
                  />
                </g>
              ))}
              <circle cx="0" cy="0" r="6.5" fill="url(#mai-center)" />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
                const rad = (a * Math.PI) / 180;
                const sx = Math.cos(rad) * 11;
                const sy = Math.sin(rad) * 11;
                return (
                  <g key={a}>
                    <line x1="0" y1="0" x2={sx} y2={sy} stroke="#C95A12" strokeWidth="0.9" />
                    <circle cx={sx} cy={sy} r="1.4" fill="#FFF2A8" />
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
