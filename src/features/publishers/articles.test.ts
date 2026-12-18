import {type PostArticle} from '#/features/articles/articles'
import {isReadableArticle} from './articles'

function article(did: string, langs?: unknown): Pick<PostArticle, 'item'> {
  return {
    item: {post: {author: {did}, record: {langs}}},
  } as unknown as Pick<PostArticle, 'item'>
}

const registry = {
  findByDid: (did?: string) =>
    did === 'did:plc:nos'
      ? {id: 'nos', name: 'NOS', domain: 'nos.nl', did, language: 'nl'}
      : did === 'did:plc:none'
        ? {id: 'none', name: 'None', domain: 'none.test', did}
        : undefined,
}

describe('isReadableArticle', () => {
  it("goes by the post's own languages first", () => {
    expect(
      isReadableArticle(article('did:plc:nos', ['en-GB']), ['en'], registry),
    ).toBe(true)
    expect(
      isReadableArticle(article('did:plc:nos', ['de']), ['en'], registry),
    ).toBe(false)
  })

  it("falls back to the publication's language when the post has none", () => {
    expect(isReadableArticle(article('did:plc:nos'), ['en'], registry)).toBe(
      false,
    )
    expect(
      isReadableArticle(article('did:plc:nos', []), ['nl'], registry),
    ).toBe(true)
  })

  it('keeps a post with no known language', () => {
    expect(isReadableArticle(article('did:plc:none'), ['en'], registry)).toBe(
      true,
    )
  })

  it('keeps everything when the reader has no languages', () => {
    expect(
      isReadableArticle(article('did:plc:nos', ['de']), [], registry),
    ).toBe(true)
  })
})
