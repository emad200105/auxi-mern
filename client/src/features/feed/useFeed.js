import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { nextSkip } from '../../lib/parts.js';

const safe = encodeURIComponent;

export function usePosts() {
  return useInfiniteQuery({
    queryKey: ['posts', 'list'],
    queryFn: ({ pageParam }) => api(pageParam ? `/posts?before=${pageParam}` : '/posts'),
    initialPageParam: null,
    getNextPageParam: ({ posts, hasMore }) => (hasMore ? posts.at(-1)?.id : undefined),
  });
}

export function usePost(postId) {
  return useQuery({
    queryKey: ['posts', 'one', postId],
    queryFn: async () => (await api(`/posts/${safe(postId)}`)).post,
  });
}

export function useComments(postId) {
  return useInfiniteQuery({
    queryKey: ['posts', 'comments', postId],
    queryFn: ({ pageParam }) => api(`/posts/${safe(postId)}/comments?skip=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: nextSkip('comments'),
  });
}
