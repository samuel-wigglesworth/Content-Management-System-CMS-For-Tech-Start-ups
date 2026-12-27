from app import app, db, MediaAsset, Page
with app.app_context():
    print("Pages:", Page.query.count())
    print("Media:", MediaAsset.query.count())
    for m in MediaAsset.query.all():
        print("  Media:", m.id, m.original_filename, m.s3_url)
    for p in Page.query.all():
        print("  Page:", p.id, p.title, p.slug, p.featured_image)
