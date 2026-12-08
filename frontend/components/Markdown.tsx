import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Safety: react-markdown does not render raw HTML unless a plugin such as
// rehype-raw is added (it is not), and its default urlTransform blocks
// javascript: and other unsafe link schemes. Images are dropped so a reply
// cannot load third-party content.
const components: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
};

export default function Markdown({ text }: { text: string }) {
  return (
    <div className="chat-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={components}
        disallowedElements={["img"]}
        unwrapDisallowed
        skipHtml
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
