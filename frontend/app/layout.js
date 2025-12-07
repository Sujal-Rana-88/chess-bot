import "../styles/globals.css";

export const metadata = {
  title: "Gemini Chess Chatbot",
  description: "Chatbot using Gemini API with a custom chess world cup restriction."
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
