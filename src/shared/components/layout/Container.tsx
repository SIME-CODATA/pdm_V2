import type { ComponentPropsWithoutRef } from 'react'

type ContainerProps = ComponentPropsWithoutRef<'div'>

export function Container({children, className = '', ...props}: ContainerProps) {
  return (
    <div className={`mx-auto w-full max-w-content px-6 sm:px-8 ${className}`}  {...props}>
      {children}
    </div>
  )
}