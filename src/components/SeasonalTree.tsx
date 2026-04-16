import React, { useEffect, useState, useMemo } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { motion, AnimatePresence, useAnimation } from 'motion/react';

interface SeasonalTreeProps {
  /** 0.2 (dry) ~ 1.0 (lush)，影响枝叶密度，默认 0.8 */
  activityLevel?: number;
  /** 是否紧凑模式（用于 Visual 顶栏等小区域） */
  compact?: boolean;
}

function seededRandom(seed: number) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

export default function SeasonalTree({ activityLevel = 0.8, compact = false }: SeasonalTreeProps) {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const controls = useAnimation();
  const [birdLanded, setBirdLanded] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleTreeClick = async () => {
    await controls.start({
      x: [0, -5, 5, -5, 5, 0],
      transition: { duration: 0.4 },
    });
  };

  const handleMouseEnter = () => {
    if (Math.random() > 0.3) setBirdLanded(true);
  };

  const handleMouseLeave = () => {
    setBirdLanded(false);
  };

  const mainBranch =
    'M-10,140 C20,100 40,80 80,60 C120,40 180,50 240,30 C280,15 320,20 360,10';
  const subBranch1 = 'M80,60 C90,80 100,90 120,100';
  const subBranch2 = 'M160,45 C170,65 190,75 210,70';
  const subBranch3 = 'M240,30 C260,10 280,5 300,15';

  const elements = useMemo(() => {
    const density = Math.max(0.3, activityLevel);
    const seed = (theme as string).split('').reduce((s, c) => s + c.charCodeAt(0), 0) + density * 100;
    let id = 0;
    const rand = (min: number, max: number) =>
      seededRandom(++id + seed) * (max - min) + min;

    const positions = [
      { x: 40, y: 90 }, { x: 60, y: 70 }, { x: 90, y: 55 }, { x: 110, y: 95 },
      { x: 140, y: 50 }, { x: 170, y: 40 }, { x: 200, y: 65 }, { x: 230, y: 35 },
      { x: 260, y: 20 }, { x: 290, y: 10 }, { x: 320, y: 15 }, { x: 340, y: 5 },
      { x: 190, y: 70 }, { x: 120, y: 100 }, { x: 210, y: 70 }, { x: 300, y: 15 },
    ];

    const activePositions = positions.filter(() => rand(0, 1) < density);
    const out: Array<{
      id: string;
      x: number;
      y: number;
      type: string;
      color: string;
      scale?: number;
      rotation?: number;
      delay?: number;
    }> = [];

    if (theme === 'spring') {
      activePositions.forEach((pos, i) => {
        out.push({
          id: `flower-${i}`,
          x: pos.x + rand(-10, 10),
          y: pos.y + rand(-10, 10),
          type: 'flower',
          color: i % 3 === 0 ? '#fbcfe8' : i % 3 === 1 ? '#f9a8d4' : '#fce7f3',
          scale: rand(0.8, 1.2) * (activityLevel < 0.5 ? 0.7 : 1),
          delay: rand(0, 1),
        });
      });
    } else if (theme === 'summer') {
      activePositions.forEach((pos, i) => {
        const leafCount = activityLevel > 0.8 ? 2 : 1;
        for (let j = 0; j < leafCount; j++) {
          out.push({
            id: `leaf-${i}-${j}`,
            x: pos.x + rand(-15, 15),
            y: pos.y + rand(-15, 15),
            type: 'leaf',
            color: j === 0 ? '#4ade80' : '#22c55e',
            rotation: rand(0, 360),
            scale: rand(0.9, 1.3) * (activityLevel < 0.5 ? 0.8 : 1),
            delay: rand(0, 0.5),
          });
        }
      });
    } else if (theme === 'autumn') {
      activePositions.forEach((pos, i) => {
        const isFalling = i % 3 === 0 && activityLevel > 0.5;
        out.push({
          id: `leaf-fall-${i}`,
          x: pos.x + rand(-10, 10),
          y: pos.y + rand(-10, 10),
          type: isFalling ? 'falling-leaf' : 'leaf',
          color: i % 2 === 0 ? '#fb923c' : '#ef4444',
          rotation: rand(0, 360),
          scale: rand(0.8, 1.1),
          delay: rand(0, 2),
        });
      });
    } else if (theme === 'winter') {
      activePositions.forEach((pos, i) => {
        if (i % 2 === 0) {
          out.push({
            id: `snow-${i}`,
            x: pos.x,
            y: pos.y - 5,
            type: 'snow-patch',
            color: '#ffffff',
            scale: rand(0.8, 1.2),
            delay: rand(0, 1),
          });
        }
      });
    }

    return out;
  }, [theme, activityLevel]);

  const branchColor = activityLevel < 0.5 ? '#8d6e63' : '#5d4037';

  return (
    <div
      className="absolute top-0 left-0 w-full overflow-visible z-0 cursor-pointer"
      style={{ height: compact ? 80 : 160 }}
      onClick={handleTreeClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <motion.svg
        width="100%"
        height="100%"
        viewBox="0 0 360 140"
        preserveAspectRatio="none"
        animate={controls}
      >
        <defs>
          <filter id="tree-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <motion.g
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, stroke: branchColor }}
          transition={{ duration: 1 }}
        >
          {[mainBranch, subBranch1, subBranch2, subBranch3].map((path, i) => (
            <motion.path
              key={`branch-${i}`}
              d={path}
              fill="none"
              strokeWidth={i === 0 ? 4 : 2}
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 2, ease: 'easeOut', delay: i * 0.2 }}
            />
          ))}
        </motion.g>

        <AnimatePresence mode="wait">
          {elements.map((el) => (
            <g key={el.id}>
              {el.type === 'flower' && (
                <motion.circle
                  cx={el.x}
                  cy={el.y}
                  r={4 * (el.scale ?? 1)}
                  fill={el.color}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  transition={{
                    delay: el.delay ?? 0,
                    duration: 0.5,
                    type: 'spring',
                  }}
                />
              )}
              {el.type === 'leaf' && (
                <motion.ellipse
                  cx={el.x}
                  cy={el.y}
                  rx={6 * (el.scale ?? 1)}
                  ry={3 * (el.scale ?? 1)}
                  fill={el.color}
                  initial={{ scale: 0, rotate: el.rotation ?? 0 }}
                  animate={{
                    scale: 1,
                    rotate: (el.rotation ?? 0) + 10,
                  }}
                  exit={{ scale: 0 }}
                  transition={{
                    scale: { delay: el.delay ?? 0, duration: 0.5 },
                    rotate: {
                      repeat: Infinity,
                      repeatType: 'reverse',
                      duration: 2,
                    },
                  }}
                />
              )}
              {el.type === 'falling-leaf' && (
                <motion.g
                  initial={{
                    x: el.x,
                    y: el.y,
                    opacity: 0,
                    scale: 0,
                  }}
                  animate={{
                    opacity: [0, 1, 1, 0],
                    y: [el.y, el.y + 100],
                    x: [el.x, el.x + (seededRandom(el.x + 1) > 0.5 ? 20 : -20)],
                    rotate: [el.rotation ?? 0, (el.rotation ?? 0) + 180],
                  }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    delay: el.delay ?? 0,
                    ease: 'linear',
                  }}
                >
                  <ellipse
                    cx="0"
                    cy="0"
                    rx="6"
                    ry="3"
                    fill={el.color}
                  />
                </motion.g>
              )}
              {el.type === 'snow-patch' && (
                <motion.path
                  d={`M${el.x - 5},${el.y} Q${el.x},${el.y - 3} ${el.x + 5},${el.y}`}
                  stroke={el.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.8 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: el.delay ?? 0, duration: 1 }}
                />
              )}
            </g>
          ))}
        </AnimatePresence>

        <AnimatePresence>
          {birdLanded && (
            <motion.g
              initial={{ opacity: 0, y: -20, x: 10 }}
              animate={{ opacity: 1, y: 0, x: 0 }}
              exit={{ opacity: 0, y: -20, x: -10 }}
              transition={{ duration: 0.5 }}
              transform="translate(180, 40)"
            >
              <text
                x="0"
                y="0"
                fontSize="20"
                style={{
                  filter: 'drop-shadow(0px 2px 2px rgba(0,0,0,0.2))',
                }}
              >
                🐦
              </text>
            </motion.g>
          )}
        </AnimatePresence>

        {theme === 'winter' && mounted && (
          <g>
            {Array.from({ length: 30 }).map((_, i) => (
              <motion.circle
                key={`snow-particle-${i}`}
                cx={seededRandom(i * 7) * 360}
                cy={-10}
                r={seededRandom(i * 11) * 1.5 + 0.5}
                fill="white"
                initial={{ y: -10, opacity: 0 }}
                animate={{
                  y: 150,
                  x: (seededRandom(i * 13) - 0.5) * 40,
                  opacity: [0, 0.8, 0],
                }}
                transition={{
                  duration: seededRandom(i * 17) * 3 + 2,
                  repeat: Infinity,
                  delay: seededRandom(i * 19) * 5,
                  ease: 'linear',
                }}
              />
            ))}
          </g>
        )}
      </motion.svg>
    </div>
  );
}
