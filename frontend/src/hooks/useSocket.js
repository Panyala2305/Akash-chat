import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { io } from 'socket.io-client';
import { addMessage, setTyping, setUserOnline, setUserOffline } from '../features/chat/chatSlice';

const useSocket = () => {
  const dispatch = useDispatch();
  const { user } = useSelector(state => state.auth);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!user) return;

    const socket = io('http://localhost:5000', {
      withCredentials: true
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('✅ Socket connected:', socket.id);
    });

    socket.on('disconnect', (reason) => {
      console.log('❌ Socket disconnected:', reason);
    });

    socket.on('connect_error', (err) => {
      console.error('❌ Socket connect_error:', err.message);
    });

    socket.on('message:new', (data) => {
      console.log('📩 message:new received:', data);
      dispatch(addMessage(data));
    });

    socket.on('typing:start', ({ userId, userName, conversationId }) => {
      dispatch(setTyping({ conversationId, userId, userName, isTyping: true }));
    });

    socket.on('typing:stop', ({ userId, conversationId }) => {
      dispatch(setTyping({ conversationId, userId, userName: '', isTyping: false }));
    });

    socket.on('user:online', ({ userId }) => {
      dispatch(setUserOnline(userId));
    });

    socket.on('user:offline', ({ userId }) => {
      dispatch(setUserOffline(userId));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, dispatch]);

  // ✅ Return the REF OBJECT, not .current
  // This way consumers always read the latest socket via socketRef.current
  return socketRef;
};

export default useSocket;