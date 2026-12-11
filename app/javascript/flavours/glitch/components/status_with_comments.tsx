import { useCallback, useEffect, useRef, useState } from 'react';

import { shallowEqual } from 'react-redux';

import { fetchContext } from 'flavours/glitch/actions/statuses_typed';
import { useVisibility } from 'flavours/glitch/hooks/useVisibility';
import { getDescendantsIds } from 'flavours/glitch/selectors/contexts';
import { selectStatusFilters } from 'flavours/glitch/selectors/filters';
import { selectStatusLoadingState } from 'flavours/glitch/selectors/statuses';
import { useAppDispatch, useAppSelector } from 'flavours/glitch/store';

import { LoadMore } from './load_more';
import { Status as StatusComponent } from './status';
import type { StatusContainerProps } from './status/types';
import classes from './status_with_comments.module.scss';

const CommentReplies = ({
  id,
  depth = 1,
  contextType,
  scrollKey,
}: Pick<StatusContainerProps, 'contextType' | 'scrollKey'> & {
  id: string;
  depth?: number;
}) => {
  const replies = useAppSelector((state) => {
    if (selectStatusFilters(state, { statusId: id, contextType }).filterAction)
      return [];

    return getDescendantsIds(state, id)
      .filter((replyId) => state.contexts.inReplyTos[replyId] === id)
      .map(
        (replyId) =>
          selectStatusLoadingState(state, { statusId: replyId, contextType })
            .status,
      )
      .filter((status) => status !== null);
  }, shallowEqual);
  const [showAll, setShowAll] = useState(false);
  const showMore = useCallback(() => {
    setShowAll(true);
  }, []);

  if (replies.length === 0) return null;

  return (
    <div className={classes.comments}>
      {(showAll ? replies : replies.slice(0, 3)).map((reply) => {
        const replyId = reply.id;
        return (
          <div className={classes.root} key={replyId}>
            <StatusComponent
              id={replyId}
              contextType={contextType}
              scrollKey={scrollKey}
            />
            {depth < 2 && (
              <CommentReplies
                id={replyId}
                depth={depth + 1}
                contextType={contextType}
                scrollKey={scrollKey}
              />
            )}
          </div>
        );
      })}
      {!showAll && replies.length > 3 && <LoadMore onClick={showMore} />}
    </div>
  );
};

export const StatusWithComments = (props: StatusContainerProps) => {
  const dispatch = useAppDispatch();
  const selectorProps = { statusId: props.id, contextType: props.contextType };
  const { status } = useAppSelector((state) =>
    selectStatusLoadingState(state, selectorProps),
  );
  const { filterAction } = useAppSelector((state) =>
    selectStatusFilters(state, selectorProps),
  );
  const original = status?.reblog ?? status;
  const statusId = original?.id;
  const repliesCount = original?.replies_count;
  const showComments = !!original && !filterAction && !props.hidden;
  const { isIntersecting, observedRef } = useVisibility();
  const lastRequest = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!isIntersecting || !showComments || !statusId || !repliesCount) return;

    // Scrolling away and back should not reload the same context.
    const requestKey = `${statusId}:${repliesCount}`;
    if (lastRequest.current === requestKey) return;
    lastRequest.current = requestKey;
    void dispatch(fetchContext({ statusId })).then((action) => {
      if (fetchContext.rejected.match(action)) lastRequest.current = undefined;
    });
  }, [dispatch, isIntersecting, showComments, statusId, repliesCount]);

  if (!original) return null;

  return (
    <div className={classes.root} ref={observedRef}>
      <StatusComponent {...props} />
      {showComments && statusId && (
        <CommentReplies
          key={statusId}
          id={statusId}
          contextType={props.contextType}
          scrollKey={props.scrollKey}
        />
      )}
    </div>
  );
};
