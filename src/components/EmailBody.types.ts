import { MessageBody } from '../gmail/types';

export interface EmailBodyProps {
  message: Pick<MessageBody, 'html' | 'text'>;
  allowRemoteImages: boolean;
}
