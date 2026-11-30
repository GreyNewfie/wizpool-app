import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import BackHeaderButton from '../components/BackHeaderButton';
import classes from './ChooseAssignmentMethodPage.module.css';
import { useSelector, useDispatch } from 'react-redux';
import { setDraftOrder } from '../state/draftSlice';

const ASSIGNMENT_METHODS = [
  {
    id: 'manual',
    label: 'Manually Assign',
    description:
      'You choose every team for each player yourself. There is no draft order or timer. Assign the rosters directly, then create the pool.',
  },
  {
    id: 'live',
    label: 'Live Draft',
    description:
      'Invite the other managers and draft together in real time. You set the timer, teams per player, and pick order, then everyone joins the lobby and picks when they are on the clock.',
  },
  {
    id: 'draft',
    label: 'Local Draft',
    description:
      'Run the draft on this device and make every pick yourself. It uses the 10-player weighted order. You can randomize that order or keep the order you entered the players. Available only for pools with 10 players.',
  },
];

export default function ChooseAssignmentMethodPage() {
  const [selectedMethod, setSelectedMethod] = useState('');
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [infoMethod, setInfoMethod] = useState(null);
  const infoCloseTimer = useRef(null);
  const pool = useSelector((state) => state.pool);
  const draftOrder = useSelector((state) => state.draft.draftOrder || 'random');
  const hasTenPlayers = (pool?.players?.length ?? 0) === 10;
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const handleMethodSelect = (method) => {
    setSelectedMethod(method);
    if (method === 'manual') {
      navigate('/choose-player');
    } else if (method === 'draft') {
      if (hasTenPlayers) {
        setOrderModalOpen(true);
      }
    } else if (method === 'live') {
      navigate('/live-draft-settings');
    }
  };

  const handleStartDraft = () => {
    if (!hasTenPlayers) return;
    navigate('/draft');
  };

  const handleCloseModal = () => setOrderModalOpen(false);

  const openInfo = (methodId) => {
    if (infoCloseTimer.current) {
      clearTimeout(infoCloseTimer.current);
      infoCloseTimer.current = null;
    }
    setInfoMethod(methodId);
  };

  const scheduleInfoClose = () => {
    if (infoCloseTimer.current) clearTimeout(infoCloseTimer.current);
    infoCloseTimer.current = setTimeout(() => setInfoMethod(null), 120);
  };

  // Close modal on Escape
  useEffect(() => {
    if (!orderModalOpen && !infoMethod) return;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (infoMethod) setInfoMethod(null);
      else setOrderModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [orderModalOpen, infoMethod]);

  useEffect(() => {
    return () => {
      if (infoCloseTimer.current) clearTimeout(infoCloseTimer.current);
    };
  }, []);

  return (
    <div className={classes['assignment-method-container']}>
      <div className={classes['assignment-method-header']}>
        <BackHeaderButton path="/create-pool" />
        <h1>Choose Assignment Method</h1>
      </div>

      <div className={classes['assignment-method-content']}>
        <p className={classes['page-description']}>
          How would you like to assign teams to players?
        </p>

        <div className={classes['method-selection-container']}>
          {ASSIGNMENT_METHODS.map((method) => {
            const isDisabled = method.id === 'draft' && !hasTenPlayers;
            const infoOpen = infoMethod === method.id;

            return (
              <div key={method.id} className={classes.methodOption}>
                <button
                  className={`${classes['method-btn']} ${selectedMethod === method.id ? classes['selected'] : ''}`}
                  onClick={() => handleMethodSelect(method.id)}
                  disabled={isDisabled}
                >
                  {method.label}
                </button>
                <button
                  type="button"
                  className={classes.infoBtn}
                  aria-label={`About ${method.label}`}
                  aria-expanded={infoOpen}
                  aria-controls={`method-info-${method.id}`}
                  onMouseEnter={() => openInfo(method.id)}
                  onMouseLeave={scheduleInfoClose}
                  onFocus={() => openInfo(method.id)}
                  onBlur={scheduleInfoClose}
                  onClick={(event) => {
                    event.stopPropagation();
                    openInfo(method.id);
                  }}
                >
                  <InfoOutlinedIcon fontSize="inherit" />
                </button>
                {infoOpen && (
                  <div
                    id={`method-info-${method.id}`}
                    className={classes.infoModal}
                    role="dialog"
                    aria-modal="false"
                    aria-labelledby={`method-info-title-${method.id}`}
                    onMouseEnter={() => openInfo(method.id)}
                    onMouseLeave={scheduleInfoClose}
                  >
                    <button
                      type="button"
                      className={classes.modalClose}
                      aria-label="Close"
                      onClick={() => setInfoMethod(null)}
                    >
                      ×
                    </button>
                    <h3
                      id={`method-info-title-${method.id}`}
                      className={classes.modalTitle}
                    >
                      {method.label}
                    </h3>
                    <p className={classes.infoBody}>{method.description}</p>
                  </div>
                )}
                {isDisabled && (
                  <p className={classes['disabled-note']}>
                    Local draft is only available for pools with 10 players
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Draft Order Modal */}
      {orderModalOpen && (
        <div
          className={classes.modalBackdrop}
          role="presentation"
          onClick={handleCloseModal}
        >
          <div
            className={classes.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={classes.modalClose}
              aria-label="Close"
              onClick={handleCloseModal}
            >
              ×
            </button>
            <h3 id="order-title" className={classes.modalTitle}>
              Choose Draft Order
            </h3>

            <div className={classes['order-options']}>
              <label
                className={`${classes['option-card']} ${draftOrder === 'random' ? classes['selected'] : ''}`}
              >
                <input
                  className={classes['option-radio']}
                  type="radio"
                  name="draftOrder"
                  value="random"
                  checked={draftOrder === 'random'}
                  onChange={() => dispatch(setDraftOrder('random'))}
                />
                <div className={classes['option-content']}>
                  <span className={classes['option-title']}>Random</span>
                  <span className={classes['option-subtitle']}>
                    The order will be randomized
                  </span>
                </div>
              </label>

              <label
                className={`${classes['option-card']} ${draftOrder === 'pool' ? classes['selected'] : ''}`}
              >
                <input
                  className={classes['option-radio']}
                  type="radio"
                  name="draftOrder"
                  value="pool"
                  checked={draftOrder === 'pool'}
                  onChange={() => dispatch(setDraftOrder('pool'))}
                />
                <div className={classes['option-content']}>
                  <span className={classes['option-title']}>Pool Order</span>
                  <span className={classes['option-subtitle']}>
                    The order will be based on the pool order
                  </span>
                </div>
              </label>
            </div>

            <div className={classes.modalActions}>
              <button
                type="button"
                className={classes.modalSecondary}
                onClick={handleCloseModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className={classes.modalPrimary}
                onClick={handleStartDraft}
                disabled={!hasTenPlayers}
              >
                Start Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
