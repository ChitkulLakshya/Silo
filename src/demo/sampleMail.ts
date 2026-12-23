import { encodeBase64Utf8, htmlToText } from '../gmail/text';
import { InlineImage, MessageBody, MessageSummary } from '../gmail/types';

export const DEMO_ACCOUNT = 'sam.okafor@fernhill.example';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface SampleMessage {
  summary: MessageSummary;
  body: MessageBody;
  /** Base64, by part ID. */
  files: Map<string, string>;
}

interface SampleFile {
  filename: string;
  content: string;
}

interface Sample {
  age: number;
  from: [name: string, email: string];
  subject: string;
  html: string;
  labels?: string[];
  to?: [name: string, email: string];
  attachments?: SampleFile[];
  inlineImages?: (InlineImage & { content: string })[];
}

/** A real one-page PDF, so that opening it works. */
function pdf(filename: string, line: string): SampleFile {
  const text = `BT /F1 20 Tf 60 760 Td (${filename.replace('.pdf', '')}) Tj /F1 12 Tf 0 -32 Td (${line}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let content = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = content.length;
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const size = objects.length + 1;
  content += `xref\n0 ${size}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${content.length}\n%%EOF`;
  return { filename, content };
}

const CHART = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120" font-family="sans-serif" font-size="13">
<text x="0" y="36" fill="#374151">A</text><rect x="24" y="18" width="178" height="28" rx="4" fill="#94a3b8"/><text x="212" y="37" fill="#374151">71%</text>
<text x="0" y="86" fill="#374151">B</text><rect x="24" y="68" width="215" height="28" rx="4" fill="#0f766e"/><text x="249" y="87" fill="#374151">86%</text></svg>`;
const paragraphs = (...lines: string[]) => lines.map((line) => `<p>${line}</p>`).join('\n');

const MAYA: Sample['from'] = ['Maya Fernandes', 'maya@fernhill.example'];
const THEO: Sample['from'] = ['Theo Lindqvist', 'theo@brightwater.example'];
const PRIYA: Sample['from'] = ['Priya Nair', 'priya@fernhill.example'];
const BUILDS: Sample['from'] = ['Fernhill Builds', 'builds@fernhill.example'];

// Everyone and every company here is made up. The .example domains can never receive mail.
const SAMPLES: Sample[] = [
  {
    age: 6 * MINUTE,
    from: MAYA,
    subject: 'Launch checklist for Thursday',
    labels: ['INBOX', 'UNREAD'],
    html:
      paragraphs('Hi Sam,', 'Here is where we are for Thursday:') +
      '<ul><li><b>Release notes</b>: done</li><li><b>Pricing page</b>: with Priya</li><li><b>Rollback plan</b>: needs your OK</li></ul>' +
      paragraphs('Could you look at the rollback plan today? A quick “looks good” is enough.', 'Thanks,<br>Maya'),
  },
  {
    age: 32 * MINUTE,
    // The kind of mail Silo is built to disarm: it claims to be internal, and the address says otherwise.
    from: ['Fernhill IT Support', 'helpdesk@fernhill-login.example'],
    subject: 'URGENT: your mailbox will be closed today',
    labels: ['INBOX', 'UNREAD'],
    html:
      '<h2 style="color:#b91c1c">Action required</h2>' +
      paragraphs(
        'Your mailbox is over its limit and will be closed in <b>2 hours</b>.',
        '<a href="https://fernhill-login.example/verify">Verify your password now</a>',
        '<i>Demo note: this is a sample phishing email. It contains a script and a hidden tracking image. Silo runs neither, and shows the sender’s real address above.</i>',
      ) +
      '<script>document.body.innerHTML = "This script ran."</script>' +
      '<img src="https://fernhill-login.example/opened.gif?user=sam" width="1" height="1">',
  },
  {
    age: 1.5 * HOUR,
    from: ['अनन्या राव', 'ananya@fernhill.example'],
    subject: 'कल की मीटिंग का समय',
    labels: ['INBOX', 'UNREAD'],
    html: paragraphs(
      'नमस्ते सैम,',
      'कल की मीटिंग सुबह 11 बजे हो सकती है? ग्राहक का बजट ₹4,50,000 है, और मैं उससे पहले आपसे बात करना चाहती हूँ।',
      'धन्यवाद,<br>अनन्या',
    ),
  },
  {
    age: 2.5 * HOUR,
    from: THEO,
    subject: 'Signed contract attached',
    labels: ['INBOX', 'STARRED'],
    html: paragraphs(
      'Hello Sam,',
      'The signed copy is attached, together with the updated schedule. We are ready to start on the 12th.',
      'Best,<br>Theo',
    ),
    attachments: [pdf('Brightwater contract.pdf', 'Sample file from the Silo demo.'), pdf('Schedule.pdf', 'Work starts on the 12th.')],
  },
  {
    age: 4 * HOUR,
    from: BUILDS,
    subject: 'main #482 passed',
    html: paragraphs('All 214 checks passed in 3 min 12 s.', 'Commit <code>a81f3c2</code> by Priya Nair: Tidy up pricing table'),
  },
  {
    age: 5 * HOUR,
    from: ['Sam Okafor', DEMO_ACCOUNT],
    to: THEO,
    subject: 'Re: Contract for the spring project',
    labels: ['SENT'],
    html: paragraphs('Hi Theo,', 'That all looks right to me. Please send the signed copy whenever it suits you.', 'Sam'),
  },
  {
    age: DAY + HOUR,
    from: ['The Weekly Kettle', 'hello@weeklykettle.example'],
    subject: 'Five teas for a cold afternoon',
    labels: ['INBOX', 'CATEGORY_PROMOTIONS'],
    html:
      '<div style="text-align:center"><img alt="Newsletter picture" width="160" src="https://raw.githubusercontent.com/ChitkulLakshya/Silo/main/assets/icon.png">' +
      '<h1 style="color:#0f766e">Five teas for a cold afternoon</h1></div>' +
      paragraphs(
        'From a smoky Lapsang to a gentle rooibos, these are the ones our readers came back to.',
        '<i>Demo note: the picture above stays blocked until you choose “Show images”. Loading it would tell the sender when, and from where, you opened this.</i>',
      ),
  },
  {
    age: DAY + 3 * HOUR,
    from: PRIYA,
    subject: 'Design review: two options for the pricing page',
    labels: ['INBOX', 'STARRED'],
    html:
      paragraphs('Hey Sam, here is how many people finished with each version:') +
      '<img src="cid:chart" alt="Bar chart: version A 71%, version B 86%" width="320" height="120">' +
      '<table cellpadding="8" style="border-collapse:collapse" border="1"><tr><th>Version</th><th>Finished</th><th>Time</th></tr><tr><td>A: three columns</td><td>71%</td><td>48 s</td></tr><tr><td>B: one slider</td><td>86%</td><td>31 s</td></tr></table>' +
      paragraphs('I would go with B. Any objections?', 'Priya'),
    inlineImages: [{ partId: '2', mimeType: 'image/svg+xml', contentId: 'chart', content: CHART }],
  },
  {
    age: DAY + 5 * HOUR,
    from: ['Café Olé Catering', 'orders@cafeole.example'],
    subject: 'Invoice for Friday’s lunch: ₹12,500',
    html: paragraphs('Dear Sam,', 'Thank you for your order. The invoice is attached and due within 14 days.', 'Café Olé'),
    attachments: [pdf('Invoice 1093.pdf', 'Friday lunch: INR 12,500')],
  },
  {
    age: DAY + 7 * HOUR,
    from: ['Commons', 'updates@commons.example'],
    subject: 'Lena Brandt replied to your post',
    labels: ['INBOX', 'UNREAD', 'CATEGORY_SOCIAL'],
    html: paragraphs('“We had the same problem. A queue on the device fixed it for us.”', '2 more people liked your post.'),
  },
  {
    age: 3 * DAY,
    from: ['Sam Okafor', DEMO_ACCOUNT],
    to: PRIYA,
    subject: 'Pricing page timeline',
    labels: ['SENT'],
    html: paragraphs('Hi Priya,', 'Could we have two versions ready to compare by Monday?', 'Sam'),
  },
  {
    age: 3 * DAY + 2 * HOUR,
    from: ['Harbour Books', 'news@harbourbooks.example'],
    subject: 'Staff picks, and 20% off this weekend',
    labels: ['INBOX', 'CATEGORY_PROMOTIONS'],
    html: paragraphs('Three novels, one cookbook and a very good book about lighthouses.', 'Use code LIGHTHOUSE at the till.'),
  },
  {
    age: 4 * DAY,
    from: MAYA,
    subject: 'Notes from the planning meeting',
    html: paragraphs(
      'Hi all,',
      'We agreed to launch in two steps, to keep the old page for a week, and to review the numbers together on Friday.',
      'Maya',
    ),
  },
];

/** Routine mail that gives the inbox enough depth to scroll. */
const routine: Sample[] = Array.from({ length: 36 }, (_, index) => ({
  age: 5 * DAY + index * 14 * HOUR,
  from: index % 4 === 3 ? MAYA : BUILDS,
  subject: index % 4 === 3 ? `Weekly update, part ${9 - Math.floor(index / 4)}` : `main #${481 - index} passed`,
  html:
    index % 4 === 3
      ? paragraphs('Hi Sam,', 'On track this week, with nothing blocked. Details are on the board.', 'Maya')
      : paragraphs(`All ${213 - index} checks passed.`),
}));

function build(sample: Sample, id: string, now: number): SampleMessage {
  const text = htmlToText(sample.html);
  const attachments = (sample.attachments ?? []).map((file, index) => ({ ...file, partId: String(index + 1) }));
  const inlineImages = sample.inlineImages ?? [];
  const toAddress = ([name, email]: [string, string]) => ({ name, email });
  return {
    summary: {
      id,
      threadId: id,
      labelIds: sample.labels ?? ['INBOX'],
      from: toAddress(sample.from),
      to: [toAddress(sample.to ?? ['Sam Okafor', DEMO_ACCOUNT])],
      subject: sample.subject,
      snippet: text.replace(/\s+/g, ' ').slice(0, 120),
      date: now - sample.age,
    },
    body: {
      html: sample.html,
      text,
      attachments: attachments.map(({ partId, filename, content }) => ({
        partId,
        filename,
        mimeType: 'application/pdf',
        size: content.length,
      })),
      inlineImages: inlineImages.map(({ partId, mimeType, contentId }) => ({ partId, mimeType, contentId })),
      replyTo: [],
      messageId: `<${id}@fernhill.example>`,
      references: '',
    },
    files: new Map([...attachments, ...inlineImages].map((file) => [file.partId, encodeBase64Utf8(file.content)])),
  };
}

export const sampleMailbox = (now: number): SampleMessage[] =>
  [...SAMPLES, ...routine].map((sample, index) => build(sample, `sample-${index}`, now)).reverse();

/** Arrives while the visitor is looking around, to show that new mail appears by itself. */
export const lateArrival = (now: number): SampleMessage =>
  build(
    {
      age: 0,
      from: PRIYA,
      subject: 'This one just arrived',
      labels: ['INBOX', 'UNREAD'],
      html: paragraphs(
        'Hi Sam,',
        'Silo asked only for what changed since its last sync, and got this one message.',
        'Now try <b>Go offline</b> at the top: archive something, reply to me, and look in the Outbox. Then go back online.',
        'Priya',
      ),
    },
    'late-arrival',
    now,
  );
