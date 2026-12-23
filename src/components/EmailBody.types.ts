import { MessageDetail } from '../gmail/types';

export interface EmailBodyProps {
  message: MessageDetail;
  allowRemoteImages: boolean;
}
