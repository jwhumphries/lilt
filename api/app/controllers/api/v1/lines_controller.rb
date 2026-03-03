# frozen_string_literal: true

module Api
  module V1
    class LinesController < ApplicationController
      before_action :set_document
      before_action :set_stanza, except: :move
      before_action :set_line, only: %i[update destroy]

      def create
        line = @stanza.lines.build(line_params)
        if line.save
          render json: { line: LineBlueprint.render_as_hash(line) }, status: :created
        else
          render json: { errors: line.errors.full_messages }, status: :unprocessable_content
        end
      end

      def update
        if @line.update(line_params)
          render json: { line: LineBlueprint.render_as_hash(@line) }
        else
          render json: { errors: @line.errors.full_messages }, status: :unprocessable_content
        end
      end

      def destroy
        @line.destroy
        render json: { message: 'Line deleted' }
      end

      def reorder
        ids = params[:ids]
        unless ids.is_a?(Array)
          return render json: { error: 'ids must be an array' }, status: :unprocessable_content
        end

        expected = @stanza.lines.pluck(:id).to_set
        unless ids.length == expected.size && ids.to_set(&:to_i) == expected
          return render json: { error: 'ids must contain exactly the stanza line IDs' },
                        status: :unprocessable_content
        end

        line_map = @stanza.lines.index_by(&:id)
        ActiveRecord::Base.transaction do
          ids.each_with_index do |id, index|
            line_map[id.to_i].update!(position: index + 1)
          end
        end
        render json: { message: 'Reordered' }
      end

      def move
        line = find_authorized_line(params[:id])
        target_stanza = @document.stanzas.find(params[:stanza_id])
        target_stanza.with_lock do
          line.update!(stanza: target_stanza, position: new_position_in(target_stanza))
        end
        render json: { line: LineBlueprint.render_as_hash(line) }
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      private

      def set_document
        @document = current_user.documents.find(params[:document_id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def set_stanza
        @stanza = @document.stanzas.find(params[:stanza_id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def set_line
        @line = @stanza.lines.find(params[:id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def line_params
        params.permit(:content, :position)
      end

      def find_authorized_line(id)
        Line.joins(:stanza).where(stanzas: { document_id: @document.id }, id: id).first!
      end

      def new_position_in(stanza)
        return stanza.lines.maximum(:position).to_i + 1 if params[:after_line_id].blank?

        anchor = stanza.lines.find(params[:after_line_id])
        stanza.lines.where('position > ?', anchor.position).update_all('position = position + 1')
        anchor.position + 1
      end
    end
  end
end
