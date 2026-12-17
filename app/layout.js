export const metadata = {
  title: 'Workforce Investment Calculator',
  description: 'Compare in-house roofing workforce investment vs subcontractor costs',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'Arial, sans-serif', background: '#f5f7fa' }}>
        {children}
      </body>
    </html>
  );
}