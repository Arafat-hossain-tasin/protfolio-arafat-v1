export const sections = [
  { id: 'about', title: 'About Me', page: 'about' },
  { id: 'education', title: 'Education', page: 'education' },
  { id: 'experience', title: 'Experience', page: 'experience' },
  { id: 'skills', title: 'Skills', page: 'skills' },
  { id: 'projects', title: 'Projects', page: 'projects' },
  { id: 'gallery', title: 'Gallery', page: 'about' },
];

const age = (() => {
  const now = new Date();
  return now.getFullYear() - 2005 - (now < new Date(now.getFullYear(), 4, 28) ? 1 : 0);
})();
const illustrativeContent = {
  about: ['About Me', `I’m Md Arafat Hossain, a ${age}-year-old computing student at Daffodil International University in Bangladesh. I build for the web and strengthen my problem-solving through competitive programming. Date of birth: 28 May 2005.`],
  education: ['Education', 'Schools, results, and current studies.'],
  experience: ['Experience', 'Programming practice and experience.'],
  skills: ['Skills', 'Tools and technologies I’m learning and using.'],
  projects: ['Projects', 'Selected projects and things I have built.'],
  gallery: ['Gallery', 'Add photos and images to your personal gallery.'],
};

export const seed = {
  profile: {
    name: 'Md Arafat Hossain', designation: 'Full-Stack Developer · FDE Mindset',
    intro: 'I approach software with an FDE mindset: understand the real problem, build end-to-end, and work closely with people to ship useful solutions. I bring a year of competitive programming practice to every challenge.',
    email: '', phone: '', location: '', website: '', linkedin: '', github: '', cvUrl: '', cvIsSample: false, imageUrl: '/assets/arafat-hossain.jpg',
  },
  content: [
    ...sections.filter(({ id }) => id === 'about').map(({ id }) => ({
      id: 'content-' + id, section: id, title: illustrativeContent[id][0],
      description: illustrativeContent[id][1], meta: '', url: '', published: true, placeholder: false,
    })),
    { id: 'education-diu', section: 'education', title: 'Daffodil International University', description: 'Undergraduate studies.', meta: '2025 – Present', url: '', published: true, placeholder: false },
    { id: 'education-ndc', section: 'education', title: 'Notre Dame College', description: 'Higher Secondary Certificate · GPA 5.00', meta: 'HSC', url: '', published: true, placeholder: false },
    { id: 'education-scpsc', section: 'education', title: 'Savar Cantonment Public School and College', description: 'Secondary School Certificate · GPA 5.00', meta: 'SSC', url: '', published: true, placeholder: false },
    { id: 'experience-cp', section: 'experience', title: 'Competitive Programming', description: 'One year of practice solving algorithmic problems and strengthening problem-solving skills.', meta: '1 year', url: '', published: true, placeholder: false },
    { id: 'skill-html', section: 'skills', title: 'HTML', description: '', meta: 'Programming', url: '', published: true, placeholder: false },
    { id: 'skill-css', section: 'skills', title: 'CSS', description: '', meta: 'Programming', url: '', published: true, placeholder: false },
    ...[
      ['Programming', 'JavaScript'], ['Programming', 'TypeScript'], ['Programming', 'Python'],
      ['Backend & Data', 'PostgreSQL'], ['Backend & Data', 'FastAPI'], ['Backend & Data', 'Next.js'],
      ['Developer Tools', 'Git & GitHub'],
      ['AI & LLM', 'Large Language Models (LLMs)'], ['AI & LLM', 'AI agent engineering'],
      ['AI & LLM', 'AI-assisted coding'], ['AI & LLM', 'AI APIs'],
      ['AI & LLM', 'Retrieval-Augmented Generation (RAG)'], ['AI & LLM', 'Semantic search'],
      ['AI & LLM', 'AI tools & function calling'], ['AI & LLM', 'AI output evaluation'],
      ['AI & LLM', 'AI safety & security'],
      ['Engineering Practices', 'Workflow automation'], ['Engineering Practices', 'AI workflow automation'],
      ['Engineering Practices', 'Modern software development process'], ['Engineering Practices', 'Software testing'],
      ['Engineering Practices', 'Code review'], ['Engineering Practices', 'CI/CD pipeline fundamentals'],
      ['Engineering Practices', 'Production software deployment'],
    ].map(([category, title], index) => ({
      id: 'skill-reference-' + index, section: 'skills', title, description: '', meta: category,
      url: '', published: true, placeholder: false,
    })),
  ],
  resources: [],
  todoTasks: [],
  announcements: [],
  activity: [],
};
