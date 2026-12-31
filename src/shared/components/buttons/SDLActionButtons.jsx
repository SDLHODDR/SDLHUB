//import React from "react";
import { Fragment } from 'react'
import EditButton from './EditButton'
import DeleteButton from './DeleteButton'

// align: 'center' (default) or 'start' (buttons line up on every row)
const SDLActionButtons = ({ actions = [], row, showEmptyDash = false, align = 'center' }) => {
  const visibleActions = actions.filter(
    action => !action.show || action.show(row)
  )

  if (visibleActions.length === 0) {
    return showEmptyDash ? (
      <div
        className='d-flex align-items-center justify-content-center'
        style={{ minWidth: '90px' }}
      >
        <span className='text-muted'>-</span>
      </div>
    ) : null
  }

  return (
    <div
      className={`d-flex align-items-center justify-content-${align} gap-2`}
      style={{ minWidth: '90px' }}
    >
      {visibleActions.map(action => {
        const isLoading = action.loading ? action.loading(row) : false
        const isDisabled =
          (action.disabled ? action.disabled(row) : false) || isLoading

        return (
          // <button
          //   key={action.key}
          //   type="button"
          //   className={`btn btn-sm ${action.className || "btn-outline-primary"} sdl-icon-btn`}
          //   onClick={() => !isDisabled && action.onClick(row)}
          //   disabled={isDisabled}
          //   aria-label={action.label}
          //   title={action.label}
          // >
          //   {isLoading ? (
          //     <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
          //   ) : (
          //     <i className={action.icon} />
          //   )}
          // </button>

          <Fragment key={action.key}>
            {action.key === 'edit' ? (
              <EditButton
                key={action.key}
                onClick={() => !isDisabled && action.onClick(row)}
                disabled={isDisabled}
                ariaLabel={action.label}
              />
            ) : action.key === 'delete' ? (
              <DeleteButton
                key={action.key}
                onClick={() => !isDisabled && action.onClick(row)}
                disabled={isDisabled}
                loading={isLoading}
                ariaLabel={action.label}
              />
            ) : (
              <button
                key={action.key}
                type='button'
                className={`btn btn-sm ${
                  action.className || 'btn-outline-primary'
                } sdl-icon-btn`}
                onClick={() => !isDisabled && action.onClick(row)}
                disabled={isDisabled}
                aria-label={action.label}
                title={action.label}
              >
                {isLoading ? (
                  <span
                    className='spinner-border spinner-border-sm'
                    role='status'
                    aria-hidden='true'
                  />
                ) : (
                  <i className={action.icon} />
                )}
              </button>
            )}
          </Fragment>
        )
      })}
    </div>
  )
}

export default SDLActionButtons
