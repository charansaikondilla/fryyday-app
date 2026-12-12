import { handlePhotos } from '../../worker/photos.js';

export const onRequest = ({ request, env }) => handlePhotos(request, env);
