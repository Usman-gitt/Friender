from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("crewder", "0003_crewderinvite_expires_at_crewderread"),
    ]

    operations = [
        migrations.RemoveField(
            model_name="crewdermember",
            name="rank_points",
        ),
    ]
