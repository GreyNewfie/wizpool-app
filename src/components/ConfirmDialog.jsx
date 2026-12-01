import React from 'react';
import Dialog from '@mui/material/Dialog';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import classes from './ConfirmDialog.module.css';

export default function ConfirmDialog({
  open,
  onConfirm,
  onClose,
  dialogTitle,
  itemName,
  message,
  confirmText = 'Delete',
  cancelText = 'Cancel',
  confirmColor = 'error',
}) {
  const isError = confirmColor === 'error';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      aria-labelledby="alert-dialog-title"
      aria-describedby="alert-dialog-description"
      PaperProps={{
        className: classes.dialogPaper,
      }}
      slotProps={{
        backdrop: {
          style: {
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
          },
        },
      }}
    >
      <div className={classes.dialogContainer}>
        <div className={classes.dialogBody}>
          <div
            className={classNames(classes.iconWrap, {
              [classes.error]: isError,
              [classes.primary]: !isError,
            })}
          >
            {isError ? (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            ) : (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            )}
          </div>

          <div className={classes.contentCol}>
            <h3 id="alert-dialog-title" className={classes.title}>
              {dialogTitle}
            </h3>
            <p id="alert-dialog-description" className={classes.message}>
              {message || `Are you sure you want to delete ${itemName}?`}
            </p>
          </div>
        </div>

        <div className={classes.actions}>
          <button type="button" className={classes.cancelBtn} onClick={onClose}>
            {cancelText}
          </button>
          <button
            type="button"
            className={classNames(classes.confirmBtn, {
              [classes.error]: isError,
              [classes.primary]: !isError,
            })}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

ConfirmDialog.propTypes = {
  open: PropTypes.bool,
  onConfirm: PropTypes.func,
  onClose: PropTypes.func,
  itemName: PropTypes.string,
  dialogTitle: PropTypes.string,
  message: PropTypes.string,
  confirmText: PropTypes.string,
  cancelText: PropTypes.string,
  confirmColor: PropTypes.string,
};
