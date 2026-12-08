export const EMAIL = "UtkarshShirbhate1311@gmail.com";

export const LINKS = {
  resume:
    "https://utkarsh-shirbhate-portfolio-website.vercel.app/Utkarsh%20Shirbhate%20Resume.pdf",
  email: `mailto:${EMAIL}`,
  linkedin: "https://www.linkedin.com/in/utkarshshirbhate/",
  github: "https://github.com/Vukung",
  portfolio: "https://utkarsh-shirbhate-portfolio-website.vercel.app",
} as const;

export const OPENING_LINE =
  "Hi, I'm Utkarsh's AI assistant. Ask me about his projects, skills or experience.";

export const STARTER_QUESTIONS = [
  "What's his strongest project?",
  "Summarize his experience",
  "What has he built with AI?",
  "What's his tech stack?",
] as const;

// Must match the backend limits in backend/app/config.py.
export const MAX_USER_CHARS = 1000;
export const MAX_HISTORY = 10;
