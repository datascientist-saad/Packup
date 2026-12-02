import { Story } from '@/components/Story';
export default function Page() {
  return <Story title="Privacy" paragraphs={['Account tokens live in this browser. Logging out revokes the refresh token on the server.', 'Transfer receipts and company documents are stored as uploads. KYC files should move to private signed URLs before a public launch.', 'We do not run third-party analytics on this build, so there is no cookie banner.']} />;
}
