import React from 'react'

/**
 * The 404 body. Mirrors Next's built-in "404 | This page could not be found." fallback so the
 * look is unchanged, but themes can replace it.
 */
export function NotFound() {
  return (
    <>
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexDirection: 'column',
          fontFamily:
            'system-ui,"Segoe UI",Roboto,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji"',
          height: '100vh',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <div>
          <style
            dangerouslySetInnerHTML={{
              __html: `body{color:#000;background:#fff;margin:0}.next-error-h1{border-right:1px solid rgba(0,0,0,.3)}@media (prefers-color-scheme:dark){body{color:#fff;background:#000}.next-error-h1{border-right:1px solid rgba(255,255,255,.3)}}`,
            }}
          />
          <h1
            className="next-error-h1"
            style={{
              display: 'inline-block',
              fontSize: 24,
              fontWeight: 500,
              lineHeight: '49px',
              margin: '0 20px 0 0',
              padding: '0 23px 0 0',
              verticalAlign: 'top',
            }}
          >
            404
          </h1>
          <div style={{ display: 'inline-block' }}>
            <h2 style={{ fontSize: 14, fontWeight: 400, lineHeight: '49px', margin: 0 }}>
              This page could not be found.
            </h2>
          </div>
        </div>
      </div>
    </>
  )
}
