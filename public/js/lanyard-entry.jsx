import React from 'react';
import { createRoot } from 'react-dom/client';
import Lanyard from './Lanyard.jsx';
const root = document.getElementById('lanyard-root');
if (root) {
  const reactRoot = createRoot(root);
  const cardProps = {
    frontImage: '/assets/id-card-front.svg',
    backImage: '/assets/id-card-back.svg',
    portraitImage: '/assets/arafat-hossain.jpg',
    strapColor: '#352047',
    strapWidth: 0.7,
    metal: 'silver',
    orientation: 'portrait',
    anchor: 'right',
    size: 0.56,
    strapLength: 0.24,
    gravity: 0.42,
    damping: 0.76,
    elasticity: 0.56,
    breeze: 0.08,
    interactive: true,
    intro: true
  };
  reactRoot.render(<Lanyard {...cardProps} />);
  fetch('/api/site', { cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      const imageUrl = data?.profile?.imageUrl;
      if (imageUrl) reactRoot.render(<Lanyard {...cardProps} portraitImage={imageUrl} />);
    })
    .catch(() => {});
}
