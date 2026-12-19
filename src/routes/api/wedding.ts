import { createFileRoute } from '@tanstack/react-router';
import { weddingGet,weddingPost } from '@/lib/wedding.server';
export const Route=createFileRoute('/api/wedding')({server:{handlers:{GET:({request})=>weddingGet(request),POST:({request})=>weddingPost(request)}}});
