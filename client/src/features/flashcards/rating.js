// Rating a card and undoing that both change which card is on the desk, so only one of
// them may run at a time. They share this key, by which the other one can be seen.
export const ratingKey = ['rating'];

export const isRating = (queryClient) => queryClient.isMutating({ mutationKey: ratingKey }) > 0;
