import React from 'react';
import { createRoot } from 'react-dom/client';
import Lanyard from './Lanyard.jsx';
const root = document.getElementById('lanyard-root');
if (root) createRoot(root).render(<Lanyard frontImage='/assets/id-card-front.svg' backImage='/assets/id-card-back.svg' strapColor='#352047' strapWidth={0.7} metal='silver' orientation='portrait' anchor='right' size={0.56} strapLength={0.24} gravity={0.42} damping={0.76} elasticity={0.56} breeze={0.08} interactive intro />);
