import { handleImage } from '../../worker/photos.js';

export const onRequest = ({ request, env }) => handleImage(request, env);
