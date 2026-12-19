import { createFileRoute } from '@tanstack/react-router';
import { WeddingPage } from './index';
import { guestName } from '@/lib/guest';
import { WEDDING, COUPLE, summary } from '@/wedding.config';

/* Personal invitation links: your-domain.example/rahul shows the same invitation, addressed to Rahul, and the link preview
   on WhatsApp reads "Rahul, you're invited". The site's own pages (/guest-dashboard, /api, assets) are matched first. */
export const Route = createFileRoute('/$guest')({
  component: Personal,
  head: ({ params }) => {
    const name = guestName(params.guest);
    if (!name) return {};
    const title = `${name}, you're invited | ${COUPLE}`;
    const description = `${name}, ${WEDDING.groom} and ${WEDDING.bride} would love to have you at their wedding. ${summary()}`;
    return { meta: [{ title }, { name: 'description', content: description }, { property: 'og:title', content: title }, { property: 'og:description', content: description }, { property: 'og:url', content: new URL('/' + encodeURIComponent(params.guest), WEDDING.siteUrl).href }] };
  },
});
function Personal() { const { guest } = Route.useParams(); return <WeddingPage guest={guestName(guest)} />; }
