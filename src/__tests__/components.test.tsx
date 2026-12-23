import { fireEvent, render, screen } from '@testing-library/react-native';
import { Composer } from '../components/Composer';
import { InboxItem } from '../components/InboxItem';
import { OutboxList } from '../components/OutboxList';
import { makeMessage } from './fakeGmail';

const mockSend = jest.fn();
const mockHold = jest.fn();
const mockArchive = jest.fn();
const mockPush = jest.fn();
const mockNotify = jest.fn();
jest.mock('../hooks/useMail', () => ({ useOutboxActions: () => ({ send: mockSend, hold: mockHold, discard: jest.fn() }) }));
jest.mock('../hooks/useMoveMessage', () => ({ useMoveMessage: () => ({ archive: mockArchive }) }));
// Swiping needs the native animation library; the row's other ways to archive do not.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({ children }: { children: unknown }) => children);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../utils/notify', () => ({
  notify: (title: string) => mockNotify(title),
  confirm: (_title: string, _message: string, _action: string, onConfirm: () => void) => onConfirm(),
}));

beforeEach(() => jest.clearAllMocks());

describe('Composer', () => {
  const draft = { to: '', subject: 'Hi', body: '' };
  const onClose = jest.fn();
  const open = () => render(<Composer initialDraft={draft} from="me@x.test" omitsAttachments={false} onClose={onClose} />);

  it('will not send to a bad address, then sends once it is fixed', async () => {
    mockSend.mockResolvedValue(undefined);
    await open();
    await fireEvent.changeText(screen.getByLabelText('To'), 'ann@x.test, bob');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(screen.getByRole('alert')).toHaveTextContent('“bob” is not a valid email address.');
    expect(mockSend).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('To'), 'ann@x.test');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(mockSend).toHaveBeenCalledWith({ ...draft, to: 'ann@x.test' }, undefined);
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the text on screen when it cannot be saved', async () => {
    mockSend.mockRejectedValue(new Error('disk full'));
    await open();
    await fireEvent.changeText(screen.getByLabelText('To'), 'ann@x.test');
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Long text');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(await screen.findByText(/Could not save this email/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Message').props.value).toBe('Long text');
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('InboxItem', () => {
  it('tells a screen reader what matters, and lets it archive without swiping', async () => {
    const message = makeMessage('1', Date.now(), ['INBOX', 'UNREAD', 'STARRED']);
    await render(<InboxItem message={message} />);
    const row = screen.getByLabelText(/^Unread\. Starred\. Ann\. .*\. Subject 1$/);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'archive' } });
    expect(mockArchive).toHaveBeenCalledWith(message);
  });
});

describe('OutboxList', () => {
  const item = { id: 7, draft: { to: 'ann@x.test', subject: '', body: '' }, problem: null, gmailDraftId: null };

  it('does not open a message that started sending in the meantime', async () => {
    mockHold.mockResolvedValue(false);
    await render(<OutboxList items={[{ ...item, sendAttempted: false }]} />);
    await fireEvent.press(screen.getByText('Edit'));
    expect(mockNotify).toHaveBeenCalledWith('Already on its way');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('offers no changes once sending has started', async () => {
    await render(<OutboxList items={[{ ...item, sendAttempted: true }]} />);
    expect(screen.queryByText('Edit')).toBeNull();
    expect(screen.queryByText('Discard')).toBeNull();
  });
});
