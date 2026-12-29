export default function BaseCard({
  as: Component = 'article',
  variant = 'aqua',
  padding = 'none',
  elevated = true,
  interactive = false,
  className = '',
  children,
  ...rest
}) {
  const classes = [
    'base-card',
    `base-card--${variant}`,
    `base-card--pad-${padding}`,
    elevated ? 'base-card--elevated' : '',
    interactive ? 'base-card--interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Component className={classes} {...rest}>
      {children}
    </Component>
  );
}
