from django.db import migrations

CATEGORIES = [
    {"id": "hiking", "label": "Hiking", "emoji": "🥾", "accent": "#34d399", "sort_order": 1},
    {"id": "run", "label": "Running", "emoji": "🏃", "accent": "#fb923c", "sort_order": 2},
    {"id": "sports", "label": "Sports", "emoji": "🏀", "accent": "#38bdf8", "sort_order": 3},
    {"id": "coffee", "label": "Coffee", "emoji": "☕", "accent": "#fbbf24", "sort_order": 4},
    {"id": "food", "label": "Food", "emoji": "🍜", "accent": "#fb7185", "sort_order": 5},
    {"id": "gaming", "label": "Gaming", "emoji": "🎮", "accent": "#a78bfa", "sort_order": 6},
    {"id": "music", "label": "Music", "emoji": "🎧", "accent": "#e879f9", "sort_order": 7},
    {"id": "study", "label": "Study", "emoji": "📚", "accent": "#22d3ee", "sort_order": 8},
    {"id": "arts", "label": "Arts", "emoji": "🎨", "accent": "#f9a8d4", "sort_order": 9},
]


def seed_categories(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    for row in CATEGORIES:
        Category.objects.update_or_create(id=row["id"], defaults=row)


def unseed_categories(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    Category.objects.filter(id__in=[row["id"] for row in CATEGORIES]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_categories, unseed_categories),
    ]
