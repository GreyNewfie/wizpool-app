import classes from './PlayerInviteStatus.module.css';
import classNames from 'classnames';
import PropTypes from 'prop-types';

export default function PlayerInviteStatus({ status }) {
  const isAccepted = status === 'accepted';

  return (
    <div className={classes['invite-status-container']}>
      <span
        className={classNames(
          classes['invite-status'],
          isAccepted ? classes.accepted : classes.pending,
        )}
      >
        {isAccepted ? 'Joined' : 'Invited'}
      </span>
    </div>
  );
}

PlayerInviteStatus.propTypes = {
  status: PropTypes.oneOf(['accepted', 'pending']).isRequired,
};
