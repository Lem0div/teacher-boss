import { io, Socket } from 'socket.io-client';

export function createSocket(): Socket {
  return io(); // 같은 origin (커스텀 서버)
}
