import React from 'react';
import { useTheme } from '@/context/ThemeContext';
import { motion } from 'motion/react';
import { Flower2, Sun, Leaf, Snowflake } from 'lucide-react';

export default function SeasonalDecor() {
  const { theme } = useTheme();
  const Icon = { spring: Flower2, summer: Sun, autumn: Leaf, winter: Snowflake }[theme] || Flower2;
  return (
    <>
      <motion.div
        className="absolute top-6 left-6 opacity-20 pointer-events-none text-[var(--color-primary-text)]"
        animate={{ y: [0, 12, 0], rotate: [0, 8, -8, 0] }}
        transition={{ duration: 5, repeat: Infinity }}
      >
        <Icon size={28} />
      </motion.div>
      <motion.div
        className="absolute bottom-16 right-6 opacity-20 pointer-events-none text-[var(--color-primary-text)]"
        animate={{ y: [0, -20, 0], x: [0, 8, 0] }}
        transition={{ duration: 6, repeat: Infinity }}
      >
        <Icon size={22} />
      </motion.div>
    </>
  );
}
