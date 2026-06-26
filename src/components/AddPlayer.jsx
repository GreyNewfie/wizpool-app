import PropTypes from 'prop-types';
import UserTextInput from './UserTextInput';
import classes from './AddPlayer.module.css';

export default function AddPlayer(props) {
  return (
    <div className={classes['player-input']}>
      <UserTextInput
        id={`player-${props.playerId}-name`}
        name={`player-${props.playerId}-name`}
        value={props.playerName}
        className={props.isCreator ? classes['admin-input'] : ''}
        placeholderText={props.isCreator ? 'Your Name' : "Player's Name"}
        handleChange={props.handlePlayerNameChange}
        autoFocus={props.autoFocusPlayerName}
      />
      <UserTextInput
        id={`player-${props.playerId}-team-name`}
        name={`player-${props.playerId}-team-name`}
        value={props.teamName}
        className={props.isCreator ? classes['admin-input'] : ''}
        placeholderText={
          props.isCreator
            ? 'Your Team Name (optional)'
            : "Player's Team Name (optional)"
        }
        handleChange={props.handleTeamNameChange}
        autoFocus={props.autoFocusTeamName}
      />
    </div>
  );
}

AddPlayer.propTypes = {
  playerId: PropTypes.number.isRequired,
  playerName: PropTypes.string.isRequired,
  teamName: PropTypes.string.isRequired,
  isCreator: PropTypes.bool,
  handlePlayerNameChange: PropTypes.func.isRequired,
  handleTeamNameChange: PropTypes.func.isRequired,
  autoFocusPlayerName: PropTypes.bool,
  autoFocusTeamName: PropTypes.bool,
};
