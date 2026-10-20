import PropTypes from 'prop-types';
import classes from './PrimaryActionButton.module.css';
import { Link } from 'react-router-dom';
import classNames from 'classnames';

export default function PrimaryActionButton(props) {
  const btnClasses = classNames(classes['primary-button'], {
    [classes['has-teams']]: props.hasTeams,
    [classes['disabled']]: props.disabled,
  });

  const linkClasses = classNames(classes['primary-link'], {
    [classes['disabled']]: props.disabled,
  });

  return props.path ? (
    <div className={classes['primary-button-container']}>
      <Link to={props.path} className={linkClasses}>
        <button
          className={btnClasses}
          onClick={props.handleClick}
          disabled={props.disabled}
        >
          <span className={classes['plus-symbol']}>{props.optionalSymbol}</span>
          <span>{props.text}</span>
        </button>
      </Link>
    </div>
  ) : (
    <div className={classes['primary-button-container']}>
      <button
        className={btnClasses}
        onClick={props.handleClick}
        disabled={props.disabled}
      >
        <span className={classes['plus-symbol']}>{props.optionalSymbol}</span>
        <span>{props.text}</span>
      </button>
    </div>
  );
}

PrimaryActionButton.propTypes = {
  text: PropTypes.string,
  handleClick: PropTypes.func,
  optionalSymbol: PropTypes.string,
  path: PropTypes.string,
  id: PropTypes.number,
  hasTeams: PropTypes.bool,
  disabled: PropTypes.bool,
};
